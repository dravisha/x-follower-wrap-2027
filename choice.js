// Compare like-for-like role matches before choosing the groups to illustrate.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const { percent, num, teamMentions } =
    typeof module !== "undefined" ? require("./model") : globalThis.WrapModel;
  const Employers =
    typeof module !== "undefined" ? require("./employers") : globalThis.WrapEmployers;
  const bySize = (a, b) => b.rows.length - a.rows.length;
  const key = (s) => s.trim().toLowerCase().replace(/s$/, "");

  // Discovery offers a single union when both descriptions occur. A
  // narrower choice in the user's focus file keeps its exact membership.
  function discover(profiles) {
    const roles = Object.entries(Focus.common).map(([name, terms]) => ({
      label: name[0].toUpperCase() + name.slice(1),
      terms,
    }));
    const observed = [];
    for (let i = 0; i < roles.length; i += 3)
      observed.push(...Focus.members(profiles, roles.slice(i, i + 3)).filter((g) => g.rows.length));
    const engineering = observed.findIndex((g) => g.label === "Engineers");
    const development = observed.findIndex((g) => g.label === "Developers");
    if (engineering >= 0 && development >= 0) {
      const [combined] = Focus.members(profiles, Focus.simple(Focus.technicalLabel));
      observed[engineering] = combined;
      observed.splice(development, 1);
    }
    return observed;
  }

  function equivalent(group, candidate) {
    // Preserve the user's definition of a built-in role, even if narrower.
    if (key(group.label) === key(candidate.label)) return true;
    // A custom union can include extra terms like "software architect".
    // Neither the union nor its constituent labels should reappear.
    const tech = (name) => ["engineer", "developer"].includes(key(name));
    if (tech(candidate.label) || Focus.combinedTechnical(candidate.label)) {
      if (Focus.combinedTechnical(group.label)) return true;
      if (Focus.combinedTechnical(candidate.label) && tech(group.label)) return true;
      const terms = new Set(group.terms.map(key));
      if (
        [Focus.common.engineers, Focus.common.developers].every((family) =>
          family.some((term) => terms.has(key(term))),
        )
      )
        return true;
    }
    const aliases = new Set(candidate.terms.map(key));
    if (group.terms.every((term) => aliases.has(key(term)))) return true;
    // members() keeps input order. Compare identities, not just group sizes.
    return (
      group.rows.length === candidate.rows.length &&
      group.rows.every(({ p }, i) => p === candidate.rows[i].p)
    );
  }

  // These phrases are clues for research, never proof of a career or a credit.
  // Use a fixed description instead of copying names or arbitrary text from bios.
  const clues = [
    [
      /\b(?:marketers?|marketing|growth|gtm)\b/i,
      "campaign credits",
      [
        "led a campaign",
        "launched a campaign",
        "campaign lead",
        "won a campaign award",
        "ran campaigns",
      ],
      "campaign credits and results in brand case studies or award listings",
    ],
    [
      /\b(?:founders?|cofounders?|entrepreneurs?)\b/i,
      "funding rounds",
      [
        "funding round",
        "seed round",
        "pre-seed round",
        "series a",
        "series b",
        "series c",
        "series d",
        "raised funding",
        "raised a round",
        "closed a round",
      ],
      "funding amounts and dates in company announcements",
    ],
    [
      /\b(?:investors?|vcs?|venture capital|fund managers?)\b/i,
      "fund management roles",
      [
        "managing partner",
        "general partner",
        "fund manager",
        "managing director",
        "venture partner",
      ],
      "partner roles on firm rosters and fund sizes in closing announcements",
    ],
    [
      /\b(?:investors?|vcs?|venture capital|fund managers?)\b/i,
      "investment deals",
      ["invested in", "led the round", "led a round", "portfolio companies", "seed checks"],
      "which deals the investors led using company financing announcements",
    ],
    [
      /\b(?:engineers?|developers?|programmers?|swe|sde)\b/i,
      "open-source contributions",
      [
        "open source contributor",
        "open-source contributor",
        "open source contributions",
        "open-source contributions",
        "open source maintainer",
        "open-source maintainer",
        "contributed to open source",
      ],
      "open-source contributions in project repositories and release notes",
    ],
    [
      /\b(?:creators?|podcasters?|streamers?|youtubers?|broadcasters?)\b/i,
      "show or channel credits",
      ["host of", "co-host of", "podcast host", "my podcast", "my channel", "my YouTube channel"],
      "host and producer credits in episode listings",
    ],
    [
      /\b(?:engineers?|developers?|designers?|founders?|creators?|product|operators?)\b/i,
      "shipped products or projects",
      [
        "shipped a product",
        "shipped products",
        "shipped a project",
        "shipped projects",
        "shipped an app",
        "launched a product",
        "launched an app",
        "launched a startup",
      ],
      "product launches and individual contributions in release notes",
    ],
    [
      /\b(?:educators?|teachers?|creators?|professors?|lecturers?)\b/i,
      "published courses",
      ["course creator", "published a course", "online course creator", "launched a course"],
      "course titles and instructor credits in course catalogues",
    ],
    [
      /\b(?:writers?|authors?|novelists?|educators?)\b/i,
      "writing or publishing credits",
      [
        "published a book",
        "published books",
        "published my book",
        "published a novel",
        "book author",
        "wrote a book",
        "author of a book",
        "published novelist",
        "published author",
        "debut novel",
        "bestselling author",
        "best-selling author",
      ],
      "book titles and publication dates in publisher catalogues",
    ],
    [
      /\b(?:actors?|actress(?:es)?|film|cinema|filmmakers?)\b/i,
      "acting or screen credits",
      [
        "film credits",
        "screen credits",
        "TV credits",
        "acted in",
        "starred in",
        "appeared in a film",
        "credited in",
        "starring in",
      ],
      "cast lists for credited roles and the films’ worldwide box office",
    ],
    [
      /\b(?:musicians?|singers?|songwriters?|composers?)\b/i,
      "recording or songwriting credits",
      [
        "recording credits",
        "songwriting credits",
        "wrote songs",
        "wrote a song",
        "released an album",
        "recorded an album",
        "debut album",
        "released a single",
        "composed the score",
        "composed music for",
      ],
      "recording credits in liner notes and chart peaks for the credited tracks",
    ],
    [
      /\b(?:students?|undergrads?|developers?|engineers?)\b/i,
      "hackathon results",
      ["hackathon winner", "hackathon finalist", "won a hackathon", "hackathon champion"],
      "hackathon projects and placements in the organizers’ results",
    ],
    [
      /\b(?:researchers?|scientists?|academics?|students?|educators?|professors?)\b/i,
      "published research",
      [
        "published papers",
        "published a paper",
        "peer-reviewed papers",
        "published research",
        "paper published",
        "co-authored a paper",
        "first author",
        "paper accepted at",
      ],
      "paper titles, authors and venues in journals or conference proceedings",
    ],
    [
      /\b(?:athletes?|sports?|players?|coaches?|olympians?)\b/i,
      "medals or championship titles",
      [
        "gold medal",
        "silver medal",
        "bronze medal",
        "world champion",
        "national champion",
        "olympic medalist",
        "olympic medallist",
      ],
      "medals and championship titles in official competition results",
    ],
    [
      /\b(?:journalists?|writers?|reporters?|media)\b/i,
      "bylines",
      ["byline", "bylines", "published in", "wrote for"],
      "article bylines and publication dates in newsroom archives",
    ],
    [
      /\b(?:artists?|designers?|photographers?|illustrators?|curators?|painters?)\b/i,
      "exhibitions",
      [
        "solo show",
        "solo exhibition",
        "exhibited at",
        "group exhibition",
        "museum exhibition",
        "curated an exhibition",
      ],
      "exhibition titles and dates in museum or gallery archives",
    ],
    [
      /\b(?:writers?|journalists?|creators?|authors?)\b/i,
      "newsletters",
      ["newsletter", "newsletters", "Substack"],
      "newsletter bylines and publication history in issue archives",
      true, // Topic only. Prefer a direct publication credit even when less frequent.
    ],
    [
      /\b(?:engineers?|developers?|researchers?|scientists?|inventors?|designers?)\b/i,
      "patents",
      ["patent", "patents", "patent holder", "patented"],
      "inventor credits and grant dates in patent records",
    ],
  ];
  function insight(group, model, lead) {
    const { label, rows } = group;
    if (!rows.length) return "No bios matched these terms.";
    if (!lead.publicCount) return "Only protected profiles matched. Skip individual research.";
    // Only reuse reviewed results explicitly linked to the same selected group.
    const milestone = model?.milestones?.find((d) => d.group === label);
    if (milestone) return "Reviewed · " + milestone.fact;
    const work = model?.works?.find((w) => w.group === label);
    if (work)
      return (
        "Reviewed · " +
        [work.title, work.context, work.metric, work.asOf].filter(Boolean).join(" · ")
      );
    const reviewed = model?.insights?.find((d) => d.checked && d.group === label);
    if (reviewed) return reviewed.label + " · At least " + num(reviewed.count) + " verified.";
    // Some verified organizations may belong to people outside this group.
    // State the scope rather than attributing the entire total to the group.
    if (model?.needsResearch && !model.needsResearch.includes(label)) {
      const scope = "Across the full export, ";
      if (model.raisedAll && /founder|entrepreneur/i.test(label))
        return (
          scope +
          num(model.companyCount) +
          (model.companyCount === 1 ? " company" : " companies") +
          " raised " +
          model.raisedAll +
          " in verified funding."
        );
      if (model.aum && /invest|venture|^VCs?$/i.test(label))
        return (
          scope +
          num(model.firms) +
          (model.firms === 1 ? " firm reports " : " firms report ") +
          model.aum +
          " in assets under management."
        );
      if (model.reviewed && /engineer|developer|research|design|programmer/i.test(label))
        return (
          scope +
          "verified affiliations cover " +
          num(model.logos.length) +
          (model.logos.length === 1 ? " team." : " teams.")
        );
    }

    const findings = [];
    if (lead.count) {
      findings.push(
        num(lead.count) +
          (lead.count === 1 ? " bio mentions " : " bios mention ") +
          lead.cue +
          (lead.companies.length ? "." : ". Unverified."),
      );
    }
    if (lead.companies.length)
      findings.push(
        "Company mentions · " +
          lead.companies.map(({ label, count }) => label + " (" + num(count) + ")").join(", ") +
          (lead.count ? ". Credits and employment are unverified." : ". Employment is unverified."),
      );
    return findings.join(" ") || "Check " + lead.check + ".";
  }

  function researchLead({ label, rows }) {
    const eligible = rows.filter(({ p }) => !p.protected);
    const topics = clues.filter(([pattern]) => pattern.test(label));
    const profiles = eligible.map(({ p }) => p);
    const companies = /engineer|developer|research|programmer|\bswe\b|\bsde\b/i.test(label)
      ? teamMentions(profiles)
          .sort((a, b) => b.count - a.count)
          .slice(0, 3)
      : [];
    // Use the same phrase boundaries, normalization and link exclusions as the
    // actual report. Count a bio once even if it matches several terms.
    const checks = topics.map(([, , terms], i) => ({ label: "Check " + i, terms }));
    const matches = [];
    for (let i = 0; i < checks.length; i += 3)
      matches.push(...Focus.members(profiles, checks.slice(i, i + 3)));
    const best = matches
      .map(({ rows }, i) => ({
        count: rows.length,
        cue: topics[i][1],
        check: topics[i][3],
        credit: rows.length && !topics[i][4] ? 1 : 0,
      }))
      .sort((a, b) => b.credit - a.credit || b.count - a.count)[0];
    return {
      publicCount: profiles.length,
      companies,
      robotics: eligible.some(({ clean }) => /\brobotics\b/.test(clean)),
      check: "official project credits for a specific contribution and its release date",
      ...best,
    };
  }

  function inspect({ profiles, withBio }, focus, model = null) {
    if (!withBio) throw Error("No bios found. Choose a profile export with descriptions.");
    const selected = focus == null ? [] : Focus.members(profiles, focus).sort(bySize);
    const pool = [...selected];
    for (const role of discover(profiles)) {
      if (!pool.some((g) => equivalent(g, role))) pool.push(role);
    }
    // Stable sort favors the original choices on ties, even at the cutoff.
    const top = pool.sort(bySize).slice(0, selected.length || 3);
    const promoted = selected.length && top.find((g) => !selected.includes(g));
    const narrowedStudents = selected.some((g) => g.narrowedStudents);
    const reasons = [];
    if (narrowedStudents)
      reasons.push(
        "The Students group requires terms such as “student” or “undergrad”. General mentions of learning or exploring don’t count.",
      );
    if (promoted) {
      const last = selected.at(-1);
      const share = (g) => percent(g.rows.length, withBio);
      const close = share(promoted) === share(last);
      const describe = (g) =>
        g.label + " (" + share(g) + (close ? ", " + num(g.rows.length) + " total" : "") + ")";
      reasons.push(describe(promoted) + " matched more bios than " + describe(last) + ".");
    }
    // Discover across the whole export so a reused handle remains ambiguous
    // even if its other record falls outside the selected profession.
    const workplaces = Employers.discover(profiles, [], { indices: true }).filter(
      (r) => r.current >= 3 && !r.label.startsWith("@"),
    );
    const descriptions = new Map();
    for (const group of new Set([...selected, ...top])) {
      const { label, rows, definition } = group;
      const lead = researchLead(group);
      if (
        workplaces.length &&
        /engineer|developer|research|programmer|\bswe\b|\bsde\b/i.test(label)
      ) {
        const members = new Set(rows.map(({ p }) => p));
        const known = new Set(lead.companies.map((c) => c.label.toLowerCase()));
        for (const org of workplaces) {
          if (known.has(org.label.toLowerCase())) continue;
          const count = org.indices.filter((i) => members.has(profiles[i])).length;
          if (count >= 3) lead.companies.push({ label: org.label, count });
        }
        lead.companies.sort((a, b) => b.count - a.count);
        lead.companies = lead.companies.slice(0, 3);
      }
      const description = {
        label,
        count: rows.length,
        definition,
        insight: insight(group, selected.includes(group) ? model : null, lead),
      };
      Object.defineProperty(description, "lead", { value: lead });
      descriptions.set(group, description);
    }
    const names = (groups) => new Intl.ListFormat("en").format(groups.map((g) => g.label));
    const question = promoted
      ? "Should I feature " + names(selected) + ", switch to " + names(top) + ", or use a mix?"
      : narrowedStudents
        ? "Should I feature " +
          names(selected) +
          " or replace Students with people learning a specific skill?"
        : "";
    // Keep overlap in the rankings. An extra question about another field
    // needs a clue beyond the same people already covered by the lineup.
    const chosen = selected.length ? selected : top;
    const covered = new Set(chosen.flatMap((g) => g.rows.map(({ p }) => p)));
    const others = pool
      .filter((g) => !chosen.includes(g))
      .map(({ label, rows }) => ({ label, rows: rows.filter(({ p }) => !covered.has(p)) }))
      .filter((g) => g.rows.length)
      .map(researchLead)
      .filter((lead) => lead.count)
      .sort((a, b) => b.credit - a.credit || b.count - a.count);
    const result = {
      selected: selected.map((g) => descriptions.get(g)),
      top: top.map((g) => descriptions.get(g)),
      otherLeads: [...new Set(others.map((lead) => lead.cue))].slice(0, 2),
      question,
      required: Boolean(promoted) || narrowedStudents,
      different: Boolean(promoted),
      narrowedStudents,
      reason: reasons.join(" "),
    };
    // Reviewed evidence may contain private identifiers. Keep it available only
    // for local generation and out of serialized previews and object spreads.
    Object.defineProperty(result, "topFocus", {
      value: top.map(({ label, terms, details }) =>
        details.length ? { label, terms, details } : { label, terms },
      ),
    });
    return result;
  }

  if (typeof module !== "undefined") module.exports = { inspect };
  else globalThis.WrapChoice = { inspect };
})();
