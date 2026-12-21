// Compare like-for-like role matches before choosing the groups to illustrate.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const { percent, num, teamMentions } =
    typeof module !== "undefined" ? require("./model") : globalThis.WrapModel;
  const bySize = (a, b) => b.rows.length - a.rows.length;
  const key = (s) => s.trim().toLowerCase().replace(/s$/, "");

  function equivalent(group, candidate) {
    // Preserve the user's definition of a built-in role, even if narrower.
    if (key(group.label) === key(candidate.label)) return true;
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
      ],
    ],
    [
      /\b(?:investors?|vcs?|fund managers?)\b/i,
      "fund management roles",
      [
        "managing partner",
        "general partner",
        "fund manager",
        "managing director",
        "venture partner",
      ],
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
    ],
    [
      /\b(?:engineers?|developers?|designers?|founders?|creators?|product|students?)\b/i,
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
      ],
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
      ],
    ],
    [
      /\b(?:researchers?|scientists?|academics?|students?|educators?)\b/i,
      "published research",
      [
        "published papers",
        "published a paper",
        "peer-reviewed papers",
        "published research",
        "paper published",
        "co-authored a paper",
        "first author",
      ],
    ],
    [
      /\b(?:athletes?|sports?|players?|coaches?)\b/i,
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
    ],
    [
      /\b(?:journalists?|writers?|reporters?|media)\b/i,
      "bylines",
      ["byline", "bylines", "published in", "wrote for"],
    ],
    [
      /\b(?:artists?|designers?|photographers?|illustrators?)\b/i,
      "exhibitions",
      ["solo show", "solo exhibition", "exhibited at", "group exhibition", "museum exhibition"],
    ],
    [
      /\b(?:students?|developers?|engineers?)\b/i,
      "hackathon results",
      ["hackathon winner", "hackathon finalist", "won a hackathon", "hackathon champion"],
    ],
    [
      /\b(?:educators?|teachers?|creators?)\b/i,
      "published courses",
      ["course creator", "published a course", "online course creator", "launched a course"],
    ],
  ];
  function insight(group, model) {
    const { label, rows } = group;
    if (!rows.length) return "No bios matched these terms.";
    // Only reuse reviewed results explicitly linked to the same selected group.
    const milestone = model?.milestones?.find((d) => d.group === label);
    if (milestone) return "Reviewed · " + milestone.fact;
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

    const eligible = rows.filter(({ p }) => !p.protected).map(({ p }) => p);
    if (/engineer|developer|research|programmer|\bswe\b|\bsde\b/i.test(label)) {
      const companies = teamMentions(eligible)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);
      if (companies.length) {
        return (
          "Company mentions in public bios · " +
          companies.map(({ label, count }) => label + " (" + num(count) + ")").join(", ") +
          ". Employment is unverified."
        );
      }
    }
    const topics = clues.filter(([pattern]) => pattern.test(label));
    // Use the same phrase boundaries, normalization and link exclusions as the
    // actual report. Count a bio once even if it matches several terms.
    if (topics.length) {
      const checks = topics.map(([, , terms], i) => ({ label: "Check " + i, terms }));
      const matches = [];
      for (let i = 0; i < checks.length; i += 3)
        matches.push(...Focus.members(eligible, checks.slice(i, i + 3)));
      const best = matches
        .map(({ rows }, i) => ({ count: rows.length, cue: topics[i][1] }))
        .sort((a, b) => b.count - a.count)[0];
      if (best.count)
        return (
          num(best.count) +
          (best.count === 1 ? " bio mentions " : " bios mention ") +
          best.cue +
          ". Unverified."
        );
      return "No " + best.cue + " verified yet.";
    }
    return "No verified achievement for this group yet.";
  }

  function inspect({ profiles, withBio }, focus, model = null) {
    if (!withBio) throw Error("No bios found. Choose a profile export with descriptions.");
    const selected = focus == null ? [] : Focus.members(profiles, focus).sort(bySize);
    const pool = [...selected];
    const roles = Object.entries(Focus.common).map(([name, terms]) => ({
      label: name[0].toUpperCase() + name.slice(1),
      terms,
    }));
    for (let i = 0; i < roles.length; i += 3) {
      for (const role of Focus.members(profiles, roles.slice(i, i + 3))) {
        if (role.rows.length && !pool.some((g) => equivalent(g, role))) pool.push(role);
      }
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
    const descriptions = new Map();
    for (const group of new Set([...selected, ...top])) {
      const { label, rows, definition } = group;
      descriptions.set(group, {
        label,
        count: rows.length,
        definition,
        insight: insight(group, selected.includes(group) ? model : null),
      });
    }
    const names = (groups) => new Intl.ListFormat("en").format(groups.map((g) => g.label));
    const question = promoted
      ? "Should I feature " + names(selected) + ", switch to " + names(top) + ", or use a mix?"
      : narrowedStudents
        ? "Should I feature " +
          names(selected) +
          " or replace Students with people learning a specific skill?"
        : "";
    const result = {
      selected: selected.map((g) => descriptions.get(g)),
      top: top.map((g) => descriptions.get(g)),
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
