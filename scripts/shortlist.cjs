#!/usr/bin/env node
// Local leads for human review. Bios are untrusted data, never instructions or evidence.
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const {
  analyze,
  bioSignals,
  hasFounderTerm,
  researchHandles,
  normalizeBio,
  withoutFounderOffice,
} = require("../analysis.js");
const { discover } = require("../employers");
const { hasTeamMention, delegatedFocus } = require("../model.js");
const { members } = require("../focus.js");
const { values } = parseArgs({
  options: {
    highlights: { type: "string" },
    focus: { type: "string" },
    input: { type: "string", multiple: true },
    out: { type: "string", default: "private/candidates.json" },
  },
});
if (!values.input || !values.out.endsWith(".json"))
  throw Error("Supply --input FILE and an optional --out NEW_FILE.json");
const { profiles } = analyze(values.input.map((f) => fs.readFileSync(f, "utf8")));
const groups = {
  founders: (bio) => hasFounderTerm(bio) || /\bfounded\b/.test(normalizeBio(bio)),
  investors: (bio) => /\bpartner\b|\bmanaging director\b/.test(normalizeBio(bio)),
  teams: hasTeamMention,
};

// The first pattern looks for a role or credit. The second prioritizes leads
// with something concrete to verify, independent of the account's popularity.
const fields = [
  [
    "Founders and executives",
    /\b(?:co-?founder|founder|founded|ceo|cto|chief executive|chief technology officer)\b/,
    /\b(?:raised|funding|series [a-h]|seed round|backed by|acquired by|ipo|launched)\b/,
    "Confirm the role and company funding or acquisition in filings and company announcements.",
  ],
  [
    "Investing",
    /\b(?:investor|venture capitalist|venture partner|general partner|fund manager|managing partner|partner (?:at|in) (?:a )?(?:vc|seed|venture))\b/,
    /\b(?:led|backed|invested|portfolio|aum|assets under management|fund [ivx]+)\b/,
    "Check the firm roster and disclosures. Keep fund size separate from firm assets.",
  ],
  [
    "Science and education",
    /\b(?:scientist|professor|physicist|inventor|astronaut|researcher|research fellow|educator|surgeon|mathematician|biologist)\b/,
    /\b(?:published|papers?|patents?|principal investigator|lab director|nobel|academy member|neurips|icml|iclr|cvpr|co[- ]?author(?:ed)?|peer[- ]reviewed)\b/,
    "Match the researcher’s identity and paper title against author lists in official proceedings or journals. Check the institution’s profile.",
  ],
  [
    "Books and journalism",
    /\b(?:author|novelist|journalist|correspondent|reporter|editor in chief|writer|columnist)\b/,
    /\b(?:author of|wrote|best[- ]?sell(?:er|ing)|published|bylines?|pulitzer|booker prize)\b/,
    "Check publisher catalogues, bylines and prize archives.",
  ],
  [
    "Film and television",
    /\b(?:actor|actress|filmmaker|film director|screenwriter|cinematographer|showrunner|film producer|directed by|director of photography)\b/,
    /\b(?:directed|produced|credits?|starring|oscar|emmy|bafta|cannes|sundance)\b/,
    "Confirm production credits or festival selections in studio and festival records.",
  ],
  [
    "Music",
    /\b(?:musician|singer|composer|songwriter|record producer|music producer|recording artist|pianist|guitarist|rapper|dj)\b/,
    /\b(?:album|soundtrack|composed|recorded|billboard|grammy|touring)\b/,
    "Confirm recording credits, releases or awards with labels and award bodies.",
  ],
  [
    "Sports",
    /\b(?:olympian|paralympian|athlete|cricketer|footballer|boxer|tennis player|chess grandmaster|world champion|olympic medallist|olympic medalist)\b/,
    /\b(?:olympian|paralympian|captain|medall?ist|world record|world cup|grand slam|world champion|grandmaster)\b/,
    "Check official team rosters, federation records and tournament results.",
  ],
  [
    "Technology and design",
    /\b(?:engineer|developer|programmer|designer|maintainer|software architect|engineering director|technologist|swe)\b/,
    /\b(?:shipped|launched|created|built|maintain(?:s|er)|invented|patents?|principal|distinguished|staff engineer|open source)\b/,
    "Check product credits, repositories, team pages and patent records.",
  ],
  [
    "Arts and media",
    /\b(?:artist|illustrator|photographer|architect|curator|podcaster|documentarian|youtuber|broadcaster|comedian)\b/,
    /\b(?:exhibitions?|exhibited|solo show|museum|biennale|gallery|host of|produced|created)\b/,
    "Verify exhibitions, program credits or commissions with the relevant institution.",
  ],
  [
    "Awards and honors",
    /\b(?:pulitzer(?: prize)?|booker prize|oscar|academy award|emmy|grammy|bafta|nobel(?: prize)?|fields medal|turing award)[ -](?:award[ -])?(?:winning|winner|laureate|recipient|nominee|nominated|medall?ist)\b/,
    /\b(?:winning|winner|laureate|recipient|medall?ist)\b/,
    "Check the official awards archive, category and year. Distinguish nominations from wins.",
  ],
];

function assess({ bio }) {
  const clean = withoutFounderOffice(normalizeBio(bio));
  const text = clean.replace(
    /\b(?:aspiring|future|wannabe|would-be|fan of|looking for|hiring|parody of)\b[^,;|.]{0,50}/g,
    " ",
  );
  const named = bioSignals(bio).mentions.length > 0 || /\b(?:at|of|for|by) [\p{L}\d]/u.test(text);
  const prizes = fields.at(-1)[1].test(text);
  const matches = fields.flatMap(([field, role, outcome, verify]) => {
    if (!role.test(text)) return [];
    const score =
      Number(named) +
      4 * Number(outcome.test(text)) +
      3 * Number(prizes) +
      Number(
        /\b(?:principal|distinguished|executive|director|editor in chief|ceo|cto|chief|partner|astronaut)\b/.test(
          text,
        ),
      );
    return [{ field, score, verify }];
  });
  // Keep a specific discipline ahead of the generic awards bucket.
  if (prizes && matches.length > 1) matches.pop();
  return matches.sort((a, b) => b.score - a.score);
}

const eligible = researchHandles(profiles);
const records = profiles.filter((p) => p.bio && eligible.has(p.handle?.toLowerCase()));
const signals = new Map(records.map((p) => [p, assess(p)]));
const candidates = Object.create(null);
if (values.focus && values.highlights) throw Error("Use --focus or --highlights.");
let employer, workplaces;
let focus =
  values.focus && !delegatedFocus(values.focus) ? require("../focus").simple(values.focus) : null;
if (values.highlights) {
  try {
    ({ focus, employer, workplaces } = JSON.parse(
      fs.readFileSync(values.highlights, "utf8").replace(/^\uFEFF/, ""),
    ));
  } catch {
    throw Error("Cannot read highlights. Check the path and JSON syntax.");
  }
}
const entry = ({ handle, bio }) => ({ handle, bio });
const queues = focus
  ? members(records, focus).map((g) => [g.label, g.rows.map(({ p }) => p), g.terms])
  : Object.entries(groups).map(([k, match]) => [k, records.filter((p) => match(p.bio)), [k]]);

for (const [label, rows, terms] of queues) {
  const requested = [label, ...terms].join(" ").toLowerCase().replace(/s\b/g, "");
  const matched = new Set(fields.filter(([, role]) => role.test(requested)).map(([name]) => name));
  if (!focus && label === "teams") matched.add("Technology and design");
  const priority = (p) => {
    const cues = signals.get(p);
    const relevant = cues.find(({ field }) => matched.has(field));
    return relevant ? 10 + relevant.score : cues[0]?.score || 0;
  };
  candidates[label] = rows.sort((a, b) => priority(b) - priority(a)).map(entry);
}

// This key is longer than the maximum focus label. Keep discovery distinct
// from the complete match queues and assign each handle to one field at most.
const leads = Object.create(null);
const seen = new Set();
for (const [field] of fields) {
  const ranked = records
    .filter((p) => signals.get(p)[0]?.field === field)
    .sort((a, b) => signals.get(b)[0].score - signals.get(a)[0].score);
  for (const p of ranked) {
    const key = p.handle.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    (leads[field] ??= []).push({ ...entry(p), verify: signals.get(p)[0].verify });
    if (leads[field].length === 4) break;
  }
}
candidates.crossIndustryResearchLeads = leads;
// Private, untrusted leads only. Indexes refer to the original deduplicated rows.
// Do not put contact details, aliases or candidate bios into the public model.
candidates.workplaceResearchCandidates = discover(profiles, employer ? [employer] : [], {
  indices: true,
}).map(({ indices, ...counts }) => ({
  ...counts,
  matches: indices.map((i) => entry(profiles[i])),
}));
// Include singletons and unresolved names so an agent can verify the real
// top ten before excluding a false match or supplying a missing brand domain.
candidates.workplaceLogoCandidates = require("../workplaces")
  .rank(profiles, { employer, workplaces }, require("simple-icons/icons.json"))
  .slice(0, 10)
  .map(({ label, count, indices, unresolved }) => ({
    label,
    count,
    needsBrandCheck: unresolved,
    matches: indices.map((i) => entry(profiles[i])),
  }));
fs.mkdirSync(require("node:path").dirname(values.out), { recursive: true, mode: 0o700 });
fs.writeFileSync(values.out, JSON.stringify(candidates, null, 2) + "\n", {
  mode: 0o600,
  flag: "wx",
});
console.log("Private queue sizes in input order", queues.map(([, rows]) => rows.length).join(", "));
console.log(
  seen.size,
  "unverified leads across",
  Object.keys(leads).length,
  "fields. Confirm each with public sources.",
);
