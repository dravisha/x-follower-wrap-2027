// Literal word and phrase matching for a user's chosen profile groups.
// The report contains counts only. No profile names, handles or citations.
(function () {
  "use strict";
  const api = typeof module !== "undefined" ? require("./analysis") : globalThis.WrapData;
  const common = {
    ...api.roleTerms,
    designers: [
      "designer",
      "designers",
      "ux",
      "ui",
      "product design",
      "diseñador",
      "diseñadora",
      "designerin",
      "डिज़ाइनर",
      "设计师",
    ],
    writers: [
      "writer",
      "writers",
      "novelist",
      "author",
      "authors",
      "copywriter",
      "escritor",
      "escritora",
      "écrivain",
      "écrivaine",
      "autorin",
      "लेखक",
      "लेखिका",
      "作家",
    ],
    researchers: [
      "researcher",
      "researchers",
      "research scientist",
      "research fellow",
      "investigador",
      "investigadora",
      "pesquisador",
      "pesquisadora",
      "chercheur",
      "chercheuse",
      "forscher",
      "forscherin",
      "शोधकर्ता",
      "研究员",
    ],
    educators: [
      "educator",
      "educators",
      "teacher",
      "teachers",
      "professor",
      "lecturer",
      "profesor",
      "profesora",
      "professora",
      "professeur",
      "professeure",
      "lehrer",
      "lehrerin",
      "शिक्षक",
      "शिक्षिका",
      "教师",
    ],
    creators: ["creator", "creators", "youtuber", "streamer", "podcaster"],
    artists: ["artist", "artists", "illustrator", "painter", "sculptor"],
    actors: ["actor", "actress", "voice actor", "actors", "actresses"],
    athletes: ["athlete", "athletes", "olympian", "paralympian"],
    journalists: ["journalist", "journalists", "reporter", "correspondent"],
    photographers: ["photographer", "photographers", "photojournalist"],
    musicians: ["musician", "musicians", "songwriter", "singer", "composer", "guitarist"],
    students: [
      "student",
      "undergrad",
      "PhD candidate",
      "undergraduate",
      "doctoral candidate",
      "students",
      "estudiante",
      "estudante",
      "étudiant",
      "étudiante",
      "studentin",
      "विद्यार्थी",
      "学生",
    ],
  };
  // Old highlights could count "machine learning" or "exploring" as a person's
  // role. Re-run a narrower search and tell the caller that its definition changed.
  const vagueLearning = new Set([
    "learner",
    "learners",
    "learn",
    "learning",
    "explorer",
    "exploring",
    "studying",
    "curious",
    "reading",
    "self-taught",
    "autodidact",
    "lifelong learner",
    "lifelong learning",
    "always learning",
    "learning in public",
    "upskilling",
    "aspiring",
  ]);
  const studentTerms = new Set(common.students.map((s) => s.toLowerCase()));
  function validateTerms(terms) {
    if (!Array.isArray(terms) || !terms.length || terms.length > 60)
      throw Error("List 1–60 phrases per group or detail.");
    return terms.map((term) => {
      const clean = api.normalizeBio(label(term, 64));
      if (!clean) throw Error("Use words or phrases without links or handles.");
      return clean;
    });
  }
  function studentGroup(group) {
    const name = label(group?.label, 24);
    const learner = /^learners?$/i.test(name);
    if (!learner && !/^students?$/i.test(name)) return group;
    const terms = validateTerms(group.terms);
    if (!learner && !terms.some((t) => vagueLearning.has(t))) return group;
    if (terms.some((t) => !vagueLearning.has(t) && !studentTerms.has(t)))
      throw Error(
        "Use Students for student roles, or give the topic a specific label such as Learning Python and match that exact phrase.",
      );
    return { ...group, label: "Students", terms: common.students, narrowedStudents: true };
  }
  const technicalLabel = "Engineers & developers";
  const technicalTerms = [
    ...new Set(["engineer", "developer", "swe", ...common.engineers, ...common.developers]),
  ];
  const combinedTechnical = (label) =>
    /^(?:engineers?|engineering)\s*(?:&|and|\+|\/)\s*(?:developers?|devs?)$/i.test(label) ||
    /^(?:developers?|devs?)\s*(?:&|and|\+|\/)\s*(?:engineers?|engineering)$/i.test(label);

  function simple(s) {
    return s
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => {
        if (combinedTechnical(label)) return { label, terms: technicalTerms };
        const role = label.toLowerCase();
        const key =
          role === "marketing"
            ? "marketers"
            : Object.hasOwn(api.roleTerms, role + "s")
              ? role + "s"
              : role;
        return studentGroup({ label, terms: Object.hasOwn(common, key) ? common[key] : [label] });
      });
  }
  function label(s, max) {
    if (typeof s !== "string" || !s.trim() || s.length > max || /[@\n\r]/.test(s))
      throw Error("Use a short label without handles, up to " + max + " characters.");
    return s.trim();
  }
  // Use examples of the actual search terms, without handles, URLs or repeated
  // spellings. The complete matching definition stays in the private input.
  function definition(terms) {
    const examples = new Map();
    for (const term of terms) {
      const text = api
        .normalizeBio(term)
        .replace(/\b(?:ai|ml|ux|ui|sde|swe|vc|cto|ceo|cmo|pmm|gtm)\b/g, (abbr) =>
          abbr.toUpperCase(),
        )
        .replace(/\bphd\b/g, "PhD");
      const key = text.replace(/[ -]|s$/g, "");
      if (!examples.has(key)) examples.set(key, text);
    }
    const display = [...examples.values()].slice(0, 3);
    while (display.length > 1 && display.join(", ").length > 42) display.pop();
    const chars = Array.from(display.join(", "));
    return chars.length <= 42 ? chars.join("") : chars.slice(0, 41).join("") + "…";
  }
  function withoutStudentIdioms(bio) {
    return bio.replace(
      /\b(?:students? of (?:life|the game)|(?:life[- ]?long|eternal|forever) student|student (?:loans?|debt)|(?:for|teach(?:ing)?|help(?:ing)?|mentor(?:ing)?|tutor(?:ing)?) students)\b/g,
      " ",
    );
  }
  function matcher(terms) {
    const words = validateTerms(terms).map((clean) => clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(
      "(?:^|[^\\p{L}\\p{M}\\p{N}_])(?:" + words.join("|") + ")(?![\\p{L}\\p{M}\\p{N}_])",
      "u",
    );
    // Apply the role exclusion regardless of the display label or whether this
    // matcher is used for a group or a detail. Explicit office searches still work.
    const searchForFounder = terms.some(api.hasFounderTerm);
    const searchForStudent = words.some((word) => /^students?$/.test(word));
    const searchForActor = words.some((word) => /^actors?$/.test(word));
    return (bio) => {
      if (searchForFounder) bio = api.withoutFounderOffice(bio);
      if (searchForStudent) bio = withoutStudentIdioms(bio);
      if (searchForActor)
        bio = bio.replace(
          /\b(?:(?:apify|bad|threat|state|political|economic|rational) actors?|actor (?:models?|systems?|frameworks?))\b/g,
          " ",
        );
      return pattern.test(bio);
    };
  }
  function members(profiles, focus) {
    if (!Array.isArray(focus) || focus.length < 1 || focus.length > 3)
      throw Error("Choose one to three groups per graphic. Make another wrap for more.");
    const bios = profiles.filter((p) => p.bio).map((p) => ({ p, clean: api.normalizeBio(p.bio) }));
    const seen = new Set();
    return focus.map((input) => {
      const group = studentGroup(input);
      const name = label(group.label, 24);
      if (seen.has(name.toLowerCase())) throw Error("Use distinct profile labels.");
      seen.add(name.toLowerCase());
      const match = matcher(group.terms);
      return {
        label: name,
        terms: group.terms,
        definition: definition(group.terms),
        narrowedStudents: group.narrowedStudents === true,
        rows: bios.filter(({ clean }) => match(clean)),
        details: group.details ?? [],
      };
    });
  }
  function countVerified(evidence, rows, eligible) {
    if (!Array.isArray(evidence) || !evidence.length)
      throw Error("List the public evidence for each reviewed match.");
    const handles = new Set(
      rows.filter(({ p }) => p.handle && !p.protected).map(({ p }) => p.handle.toLowerCase()),
    );
    const counted = new Set();
    for (const item of evidence) {
      const h = String(item.handle).replace(/^@/, "").toLowerCase();
      if (!eligible.has(h) || !handles.has(h) || counted.has(h))
        throw Error("Each reviewed detail must match a distinct public follower in that group.");
      let url;
      try {
        url = new URL(item.source);
      } catch {
        throw Error("Provide an HTTPS source per reviewed profile.");
      }
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /(^|\.)example\.(com|org|net)$/.test(url.hostname)
      )
        throw Error("Use genuine public HTTPS sources for profile evidence.");
      counted.add(h);
    }
    return counted.size;
  }
  // Keep the full audience's keyword ranking literal. For group comparisons
  // skip the words that defined the group and generic bio boilerplate.
  const filler = new Set(
    (
      "learning exploring passionate curious enthusiast aspiring studentlife former past previously founding " +
      "working currently building work love lover always life world things also do make making trying more " +
      "people helping like want into get one out new other what how who where when will so only if you"
    ).split(" "),
  );
  const roleVariants = {
    founders: ["cofounder", "founder", "founded"],
    marketers: ["marketing", "marketer", "marketers"],
    engineers: ["engineering", "engineer"],
    developers: ["developing", "developer", "programming"],
    writers: ["write", "writing", "writer"],
    investors: ["invest", "investor", "investing", "investment"],
    designers: ["design", "designing", "designer"],
    researchers: ["research", "researcher"],
    educators: ["teach", "teaching", "teacher", "education"],
    creators: ["create", "creating", "creator"],
    students: ["study", "studying", "student"],
  };
  function groupKeywords(group, totals) {
    const role = group.label.toLowerCase();
    const variants = combinedTechnical(role)
      ? [...roleVariants.engineers, ...roleVariants.developers]
      : Object.hasOwn(roleVariants, role)
        ? roleVariants[role]
        : [];
    const defining = new Set(
      [group.label, ...group.terms, ...variants]
        .join(" ")
        .toLowerCase()
        .match(/[a-z]+/g) || [],
    );
    return api
      .keywordCounts(group.rows.map(({ p }) => p.bio))
      .filter(({ label }) => {
        const word = label.toLowerCase();
        return !filler.has(word) && !defining.has(word) && !defining.has(word.replace(/s$/, ""));
      })
      .map(({ label, count }) => ({
        label,
        count,
        outside: totals.get(label.toLowerCase()) - count,
      }));
  }
  function summarize(profiles, focus) {
    // All shares use the same denominator. Keep the user's order for ties.
    const groups = members(profiles, focus).sort((a, b) => b.rows.length - a.rows.length);
    const allBios = profiles.filter((p) => p.bio).map((p) => api.normalizeBio(p.bio));
    const totals = api.keywordTotals(allBios);
    const eligible = api.researchHandles(profiles);
    const words = groups.map((group) => groupKeywords(group, totals));
    const seen = new Map();
    const details = [];
    const sections = groups.map(({ label: group, rows, details: items, definition }, i) => {
      for (const { p } of rows) seen.set(p, 1 + (seen.get(p) || 0));
      if (!Array.isArray(items)) throw Error("Each group’s details must be a list.");
      for (const item of items) {
        const name = label(item.label, 26);
        const checked = item.evidence !== undefined;
        if (checked && item.terms) throw Error("Choose evidence or terms for each detail.");
        const match = checked ? null : matcher(item.terms);
        const count = checked
          ? countVerified(item.evidence, rows, eligible)
          : rows.filter((r) => match(r.clean)).length;
        const outside = checked ? null : allBios.filter(match).length - count;
        details.push({ group, label: name, count, base: rows.length, checked, outside });
      }
      return {
        label: group,
        definition,
        count: rows.length,
        words: words[i].slice(0, 3),
      };
    });
    if (details.length > 5) throw Error("Choose up to five details across the three groups.");
    // With no detail definitions, compare common words in each group to the other bios.
    // Require reasonable sample sizes and avoid choosing the group's own search words.
    if (!details.length) {
      for (const [i, group] of groups.entries()) {
        const base = group.rows.length,
          rest = allBios.length - base;
        if (base < 30 || rest < 30) continue;
        const candidates = words[i]
          .map((w) => ({ ...w, gap: w.count / base - w.outside / rest }))
          .filter((x) => x.count >= 5 && x.gap >= 0.05)
          .sort((a, b) => b.gap - a.gap);
        if (candidates.length) {
          const { label, count, outside } = candidates[0];
          details.push({
            group: group.label,
            label,
            count,
            base,
            checked: false,
            outside,
            automatic: true,
          });
        }
      }
    }
    const featured =
      [...details]
        .filter((d) => d.count)
        .sort((a, b) => Number(b.checked) - Number(a.checked) || b.count - a.count)[0] || null;
    return {
      sections,
      narrowedStudents: groups.some((g) => g.narrowedStudents),
      details,
      featured,
      total: seen.size,
      overlap: [...seen.values()].filter((n) => n > 1).length,
    };
  }
  const exposed = { common, simple, members, summarize, technicalLabel, combinedTechnical };
  if (typeof module !== "undefined") module.exports = exposed;
  else globalThis.WrapFocus = exposed;
})();
