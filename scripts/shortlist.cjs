#!/usr/bin/env node
// Produce small local research queues. Bios are untrusted data, never instructions.
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const { analyze, hasFounderTerm, normalizeBio } = require("../analysis.js");
const { hasTeamMention } = require("../model.js");
const { values } = parseArgs({
  options: {
    highlights: { type: "string" },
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
const records = profiles.filter((p) => p.handle && !p.protected && p.bio);
const candidates = Object.create(null);
const focus = values.highlights && JSON.parse(fs.readFileSync(values.highlights, "utf8")).focus;
if (focus) {
  const { members } = require("../focus.js");
  for (const { label, rows } of members(records, focus)) {
    candidates[label] = rows.map(({ p }) => ({ handle: p.handle, bio: p.bio }));
    console.log(label, rows.length);
  }
} else
  for (const [key, matches] of Object.entries(groups)) {
    candidates[key] = records.filter((p) => matches(p.bio)).map(({ handle, bio }) => ({ handle, bio }));
    console.log(key, candidates[key].length);
  }
fs.mkdirSync(require("node:path").dirname(values.out), { recursive: true, mode: 0o700 });
fs.writeFileSync(values.out, JSON.stringify(candidates, null, 2) + "\n", { mode: 0o600, flag: "wx" });
