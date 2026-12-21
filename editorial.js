// Private editorial notes on the aggregate model. Source checks still require
// a person or agent to read the actual credits and match each public account.
(function () {
  "use strict";

  const checks = [
    [
      /founder|entrepreneur/i,
      "Match each founder to a company and total distinct financing disclosures. Try a product launch if funding is private.",
    ],
    [
      /investor|fund manager|venture|\bVCs?\b/i,
      "Check partner rosters and fund closing announcements. Keep fund size separate from firm assets.",
    ],
    [
      /game developer|game designer/i,
      "Match the game credits to the publisher’s sales figures or an award shortlist.",
    ],
    [
      /engineer|developer|programmer|\bSWEs?\b/i,
      "Check current teams and identify a shipped feature in release notes or a public project history.",
    ],
    [
      /research|scientist|academic/i,
      "Check authorship and venue, then compare citations from the same index on the same date.",
    ],
    [
      /\b(?:actors?|actress(?:es)?|film(?:makers?)?|cinema|movie directors?)\b/i,
      "Confirm a cast credit, then check the film’s worldwide gross or an award record.",
    ],
    [
      /musician|singer|songwriter|composer/i,
      "Match a track credit to its peak position and date on a named chart.",
    ],
    [
      /writer|author|novelist|journalist/i,
      "Check a byline or publisher catalogue against prize, translation or adaptation records.",
    ],
    [
      /educator|teacher|professor/i,
      "Look for an instructor credit and a course completion or classroom adoption record.",
    ],
    [
      /student|undergrad/i,
      "Check project credits and competition results for a prototype, prize or documented result.",
    ],
    [
      /creator|podcast|streamer|youtube/i,
      "Check episode credits and a dated audience figure or independent award.",
    ],
    [
      /designer|artist|photographer|architect/i,
      "Check project credits and look for adoption, an exhibition or a design award.",
    ],
    [
      /\b(?:athletes?|sports?|olympians?)\b/i,
      "Check the official event results for a placing, medal or record.",
    ],
  ];

  function investigate(group) {
    const check = checks.find(([pattern]) => pattern.test(group));
    return (
      (check?.[1] || "Look for a credited project, award or documented outcome.") +
      " If needed, try another public candidate."
    );
  }

  const words = (s) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[‘’']/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();

  // Flag recognizable filler in English. A named award, release or discovery
  // can be worth sharing even if it contains no number. Numeric claims alone
  // are never promoted to sourced findings.
  const boilerplate = new Set(
    (
      "a an the this is are some lots many of very big great successful incredible notable famous well " +
      "known world class talented leading amazing impressive interesting important influential renowned " +
      "cool ai tech software founder engineer investor writer creator researcher artist actor musician " +
      "designer people leader follower professional startup company companies project thing work follow " +
      "me on x"
    ).split(" "),
  );
  function weakness(fact, group = "") {
    const s = words(fact);
    const topic = /\b(?:ai|ml|artificial intelligence|machine learning)\b/.test(s);
    if (
      /\b(?:bios|keywords?|mentions?|mentioning)\b/.test(
        s.replace(/\bhonou?rable mentions?\b/g, ""),
      ) ||
      /^(?:ai|ml|artificial intelligence|machine learning)$/.test(s) ||
      (topic && /\b(?:more often|as often|appears?|say|talk about|showed up|times more)\b/.test(s))
    )
      return "bio-comparison";
    if (
      /\b(?:worlds (?:biggest|best|largest|top)|(?:biggest|best|largest) (?:ever|in the world)|most cited (?:paper|study) ever)\b/.test(
        s,
      )
    )
      return "ranking-scope";

    const singular = (word) => word.replace(/s$/, "");
    const role = words(group).split(" ").map(singular);
    const tokens = s.split(" ");
    if (
      tokens.some((w) => role.includes(singular(w))) &&
      tokens.some((w) => /^\d+$/.test(w)) &&
      tokens.every(
        (w) =>
          role.includes(singular(w)) ||
          /^(?:\d+|percent|of|are|is|the|my|all|x|audience|followers?|follows?|me|identify|as|accounts?|profiles?|group)$/.test(
            w,
          ),
      )
    )
      return "role-repeat";
    if (
      !s ||
      tokens.every(
        (word) =>
          boilerplate.has(word) || boilerplate.has(singular(word)) || role.includes(singular(word)),
      ) ||
      /\b(?:doing (?:great|cool|amazing) things|works? in (?:tech|ai|software)|building (?:a |an )?(?:startup|company|app|product)|raised (?:money|funding))$/.test(
        s,
      )
    )
      return "generic";
    return "";
  }

  const messages = {
    "bio-comparison": "The line describes wording in bios. Look for a concrete contribution.",
    "role-repeat": "The group size is already in the audience breakdown.",
    "ranking-scope": "The ranking makes an absolute claim. State the comparison set and date.",
    generic: "The line gives a role or praise without a specific achievement.",
    repeated:
      "Two highlights use the same wording. Keep the claim once or distinguish the contributions.",
    "missing-highlight": "This group has no supporting credit in the draft.",
  };

  function review(m) {
    const issues = [];
    const selected = m.focus?.sections || [];
    const seen = new Set();
    const evidence = new Map();
    function flag(code, group, message = messages[code], action = investigate(group)) {
      if (!issues.some((i) => i.group === group && i.code === code))
        issues.push({ code, group, message, action });
    }
    if (m.skipped || m.withBio < m.total / 2)
      flag(
        "coverage",
        "",
        "Some rows were skipped or most profiles have no bio.",
        "Check the export and description column. Label a partial sample before interpreting it.",
      );

    // Only group labels from the selected lineup may appear in diagnostics.
    // Never echo profile text, milestone copy, titles, handles or source links.
    for (const item of m.milestones || []) {
      const group = selected.find((g) => g.label === item.group)?.label || "";
      const key = words(item.fact);
      const problem = seen.has(key) ? "repeated" : weakness(item.fact, group);
      seen.add(key);
      if (problem) flag(problem, group);
      else if (group) evidence.set(group, "achievement");
    }
    for (const { group } of m.works || []) evidence.set(group, "work");
    for (const group of m.organizationGroups || []) evidence.set(group, "organization");
    for (const item of m.insights || []) {
      if (
        !item.checked ||
        !item.count ||
        evidence.has(item.group) ||
        !selected.some((g) => g.label === item.group)
      )
        continue;
      const weak = weakness(item.label, item.group);
      if (weak) flag(weak, item.group);
      else evidence.set(item.group, "reviewed-count");
    }

    const coverage = selected.map(({ label: group, count }) => {
      const basis = evidence.get(group);
      if (!count)
        flag(
          "no-matches",
          group,
          "No bios matched this definition.",
          "Check the role terms and offer a group with matches before researching individuals.",
        );
      else if (!basis && !issues.some((i) => i.group === group)) flag("missing-highlight", group);
      return { group, covered: Boolean(count && basis), basis: basis || (count ? "bios" : "none") };
    });
    return { ready: issues.length === 0, coverage, issues };
  }

  const api = { review, weakness };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapEditorial = api;
})();
