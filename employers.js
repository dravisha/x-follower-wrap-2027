// Discovery is private. Review the actual matches and supply a public organization
// name before publishing. A mention, a handle or a job title cannot verify a job.
(function () {
  "use strict";

  const key = (s) => s.toLowerCase();
  const handle = /^@[a-z0-9_]{1,15}$/i;
  const name = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}&-]*(?: [\p{L}\p{N}][\p{L}\p{N}\p{M}&-]*){0,3}$/u;
  const weakTopic =
    /^(?:applied|generative|gen|agentic|building|learn(?:ing)?|interested|love|explor(?:e|ing)|tech|marketing|using|future|full[ -]?stack|startup|data|open|deep|science|research|software|design|user|product|machine|health|education|artificial|study(?:ing)?) /i;
  const generic =
    /^(?:ai|ml|it|stealth|home|large|school|university|college|labs?|full[ -]?stack|open[ -]?source|machine learning|artificial intelligence|software engineering|(?:big |deep |fin)?tech|office|(?:remote )?work|marketing|sales|growth|software|hardware|engineering|research|life|localhost|night|scale|heart|first|best|company|companies|moment|present|all|remote)$/i;
  const unsafe =
    /\b(?:never|no|not|anymore|until|startup|startups|company|companies|alumnus|soon|yesterday|tomorrow|someday|hopefully|dream|next|future|formerly|previously|previous|former|ex|past|alum(?:ni)?|left|quit|before|from|retired|ended|hiring|seeking|looking|hope|aspiring|interested|fan|parody|ignore|instructions?|click|download|visit|please|you|your|they|their|we|our|i|my|him|me|he|she|is|was|am|as|and|or|the|in|at|of|on|for|to|with|working|email|www|https?)\b|\d{4}/i;
  function usable(s) {
    return (
      s.length >= 2 &&
      s.length <= 40 &&
      s.normalize("NFKC") === s &&
      name.test(s) &&
      /\p{L}/u.test(s) &&
      !unsafe.test(s.replace(/^the /i, "")) &&
      !generic.test(s.replace(/^the /i, ""))
    );
  }

  // A job title must describe the speaker. In particular, exclude "my friend
  // works at", "formerly an engineer at", "I'd love to work at" and job ads.
  const role =
    /^(?:(?:i|i am|i['’]m) )?(?:(?:now|currently) )?(?:an? )?(?:(?:senior|sr|junior|jr|staff|principal|lead|founding|chief|head of|vp of|product|engineering|design|research|ml|ai|applied|machine learning|deep learning|data|software|hardware|platform|cloud|full[ -]stack|front[ -]?end|back[ -]?end|systems?|infra|security|mobile|devops|co[- ]?founder (?:&|and)) ){0,5}(?:work|working|employed|engineer|engineering|(?:swe|sde)(?:\d|[ -](?:\d|i{1,3}|iv))?|sre|developer|dev|programmer|scientist|researcher|research|designer|design|manager|director|executive|pm|product|marketing|growth|sales|operations|recruiter|analyst|intern|editor|reporter|writer|journalist|partner|lead|co[- ]?founder|founder|ceo|cto|coo|cfo|vp)$/i;

  // Generic job descriptions and fields are especially misleading when
  // considering a single profile as an organization candidate.
  const genericWorkplace =
    /^(?:self(?:[ -]?employed)?|freelanc(?:e|er|ing)|independent|consulting|stealth(?: mode)?|personal projects?|web3?|coding|tech industry|(?:software|web|app|mobile|game|product|business) development|(?:product|graphic|ux|ui|web) design|data science|deep learning|(?:applied|generative|agentic|building|learning|using|exploring|studying|future|artificial|gen) (?:ai|ml)|(?:computer|social) science|(?:ai|ml|user|market) research)$/i;

  function companyIn(line) {
    const part = line
      .trim()
      .replace(/^[^\p{L}\p{N}@]+/u, "")
      .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F ]+$/u, "");
    if (part.length > 180) return;
    const match = part.match(/^(.+) (at |for |of |@ |(?=@))(.+)$/i);
    if (!match) return;
    let [, title, link, label] = match;
    if (!link && / (at|for|of)$/i.test(title)) {
      link = title.slice(title.lastIndexOf(" ") + 1) + " ";
      title = title.slice(0, title.lastIndexOf(" "));
    }
    if (!role.test(title) || role.test(label) || genericWorkplace.test(label)) return;
    if (/^of /i.test(link) && !/(?:founder|ceo|cto|coo|cfo)$/i.test(title)) return;
    if (/^for /i.test(link) && !/(?:work|working)$/i.test(title)) return;
    if (handle.test(label)) return label;
    // Without an approved alias, take only a complete name at a clause boundary.
    if (
      usable(label) &&
      (/^\S+$/u.test(label) ||
        /^(?:[\p{Lu}\p{Lt}\d]\S* ){1,3}[\p{Lu}\p{Lt}\d]\S*$/u.test(label) ||
        / (?:ai|labs|inc|robotics|ventures|systems|technologies|studios|research)$/i.test(label))
    )
      return label;
  }

  function clean(bio) {
    return bio
      .normalize("NFKC")
      .replace(/\b(sr|jr)\.(?= )/gi, "$1")
      .replace(/(?:https?:\/\/|www\.)\S+/giu, " / ")
      .replace(/[^\s,;|]+/g, (token) =>
        /[\w.%+]@|\b[\w-]+\.[a-z]{2,}\b/iu.test(token) ? " / " : token,
      )
      .replace(/[^\S\r\n]+/gu, " ");
  }

  function entries(profiles) {
    // analyze() deduplicates imports. Reused handles and name-only exports
    // still cannot identify an individual contributor for a workplace claim.
    const handles = new Map();
    for (const p of profiles) {
      if (!p.handle) continue;
      const h = key(p.handle);
      handles.set(h, handles.has(h) ? null : p);
    }
    const result = [];
    profiles.forEach((p, index) => {
      if (!p.bio || p.protected || (!p.id && !p.handle)) return;
      if (p.handle && !handles.get(key(p.handle))) return;
      const text = clean(p.bio),
        current = new Set();
      const clauses = text
        .split(/[|•·,;:.!\r\n/—–]+/u)
        .map((t) => t.trim())
        .filter(Boolean);
      for (const [i, clause] of clauses.entries()) {
        if (
          /\b(?:ex|previously|former|formerly|past|was|not|never|aspiring|wanted|hiring|interested in|looking for)$/i.test(
            clauses[i - 1] || "",
          )
        )
          continue;
        if (
          /^(?:\d{4}|former(?:ly)?$|until\b|no longer\b|retired$|alumni?$)/i.test(
            clauses[i + 1] || "",
          )
        )
          continue;
        const label = companyIn(clause);
        if (label) current.add(label);
      }
      result.push({ text, current, index });
    });
    return result;
  }

  // Alternate spellings must refer to the same organization. Never infer a
  // domain from the words in a bio, or merge a parent company and its lab.
  const knownNames = [
    ["Sarvam AI", "Sarvam", "SarvamAI", "@SarvamAI"],
    ["OpenAI", "@OpenAI"],
    ["Anthropic", "@AnthropicAI"],
    ["Google DeepMind", "DeepMind", "@GoogleDeepMind", "@DeepMind"],
    ["Microsoft Research", "@MSFTResearch"],
    ["Microsoft", "@Microsoft"],
    ["NVIDIA", "@nvidia"],
    ["Amazon", "@amazon"],
    ["Mistral AI", "MistralAI", "@MistralAI"],
    ["IBM", "@IBM"],
    ["Oracle", "@Oracle"],
    ["Netflix", "@netflix"],
    ["Google", "@Google"],
    ["Stripe", "@stripe"],
    ["GitHub", "@github"],
    ["Figma", "@figma"],
    ["Shopify", "@shopify"],
    ["Adobe", "@adobe"],
    ["Spotify", "@spotify"],
    ["Meta", "@meta"],
    ["Airbnb", "@airbnb"],
    ["Uber", "@uber"],
    ["Apple", "@apple"],
  ];

  // Explicit mappings alone may combine differently spelled names or handles.
  // Keep review labels separate from spellings extracted from untrusted bios.
  function scan(profiles, selections, includeIndices) {
    const rows = new Map(),
      terms = new Map();
    function register(label, aliases = []) {
      const r = { label, mentions: 0, current: 0 };
      if (includeIndices) r.indices = [];
      rows.set(key(label), r);
      for (const term of [label, ...aliases]) {
        const k = key(term);
        if (terms.has(k) && terms.get(k) !== r) throw Error("Company aliases must be unambiguous.");
        terms.set(k, r);
      }
    }
    for (const s of selections) {
      const aliases = s?.aliases === undefined ? [] : s.aliases;
      if (
        typeof s?.label !== "string" ||
        Object.keys(s).some((k) => k !== "label" && k !== "aliases") ||
        !usable(s.label) ||
        !Array.isArray(aliases) ||
        aliases.length > 8 ||
        aliases.some((t) => typeof t !== "string" || !(usable(t) || handle.test(t)))
      )
        throw Error(
          "Supply a short public company name and up to eight exact names or X handles as aliases.",
        );
      register(s.label, aliases);
    }
    // Apply identical name mappings in discovery, headlines and logo ranks.
    // Explicit review controls the displayed spelling and cannot split one
    // known organization into two competing entries.
    for (const names of knownNames) {
      const keys = names.map(key);
      const configured = new Set(keys.map((k) => terms.get(k)).filter(Boolean));
      if (configured.size > 1) throw Error("Company aliases must be unambiguous.");
      if (!configured.size) register(names[0], names.slice(1));
      else {
        const [row] = configured;
        for (const k of keys) terms.set(k, row);
      }
    }
    const bios = entries(profiles);
    for (const { current, text } of bios) {
      for (const label of current) if (!terms.has(key(label))) register(label);
      // Brand-like names and social mentions also supply private leads, even
      // when nobody has made an explicit employment claim.
      for (const [label] of text.matchAll(
        /(?<![\p{L}\p{N}_@])(?:@[\w]{1,15}|\p{Lu}[\p{L}\p{N}-]+ (?:AI|Labs|Robotics|Technologies|Inc|Studios|Research|Ventures|Systems)|\p{Lu}\p{Ll}+(?:AI|Labs|Robotics|Technologies|Studios|Ventures|Systems))(?![\p{L}\p{N}_])/gu,
      )) {
        if (
          (handle.test(label) || (usable(label) && !weakTopic.test(label))) &&
          !terms.has(key(label))
        )
          register(label);
      }
    }
    // Count distinct profiles per company across all of its accepted spellings.
    for (const { text, current, index } of bios) {
      const claims = new Set([...current].map((label) => terms.get(key(label))));
      const mentions = new Set(claims);
      for (const sequence of key(text).matchAll(
        /@[a-z0-9_]+|[\p{L}\p{N}\p{M}&-]+(?: [\p{L}\p{N}\p{M}&-]+)*/gu,
      )) {
        const words = sequence[0].split(" ");
        for (let i = 0; i < words.length; i++) {
          let s = "";
          for (let j = i; j < Math.min(i + 4, words.length); j++) {
            s += (j === i ? "" : " ") + words[j];
            const r = terms.get(s);
            if (r) mentions.add(r);
          }
        }
      }
      for (const r of claims) {
        r.current++;
        if (includeIndices) r.indices.push(index);
      }
      for (const r of mentions) r.mentions++;
    }
    return [...rows.values()];
  }

  function discover(profiles, selections = [], { indices = false } = {}) {
    const selected = new Set(selections.map((s) => s?.label));
    return scan(profiles, selections, indices)
      .filter((r) => r.mentions >= 3)
      .sort(
        (a, b) =>
          b.current - a.current || b.mentions - a.mentions || a.label.localeCompare(b.label, "en"),
      )
      .filter((r, i) => i < 10 || selected.has(r.label));
  }

  // Private research only. Keep the complete ranking, including singletons,
  // separate from the threshold for a publishable workplace headline.
  function ranked(profiles, selections = [], { indices = false } = {}) {
    return scan(profiles, selections, indices)
      .filter((r) => r.current > 0)
      .sort((a, b) => b.current - a.current || key(a.label).localeCompare(key(b.label), "en"));
  }

  function reviewed(profiles, selection) {
    const [{ label, current }] = scan(profiles, [selection], false);
    if (current < 3)
      throw Error(
        "A company headline needs at least three distinct public profiles with current role cues.",
      );
    return {
      label,
      current,
      fact: current.toLocaleString("en-US") + " of my followers say they work at " + label,
    };
  }

  const api = { discover, reviewed, ranked };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapEmployers = api;
})();
