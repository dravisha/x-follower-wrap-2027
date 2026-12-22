// Produce a small, shareable model. Private records and research links stay local.
(function () {
  "use strict";
  const Story = typeof module !== "undefined" ? require("./story") : globalThis.WrapStory;
  const Topics = typeof module !== "undefined" ? require("./topics") : globalThis.WrapTopics;
  const Fields = typeof module !== "undefined" ? require("./fields") : globalThis.WrapFields;
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const { bioSignals, researchHandles } =
    typeof module !== "undefined" ? require("./analysis.js") : globalThis.WrapData;
  const brands = [
    ["openai", "OpenAI", /\bopenai\b/i, 66],
    ["anthropic", "Anthropic", /\banthropic(?:ai)?\b/i, 68],
    ["deepmind", "Google DeepMind", /\b(?:google\s*)?deepmind\b/i, 64],
    ["microsoft", "Microsoft Research", /\b(?:microsoft\s*research|msftresearch)\b/i, 53],
    ["nvidia", "NVIDIA", /\bnvidia\b/i, 77],
    ["amazon", "Amazon", /\bamazon\b/i, 65],
    ["mistral", "Mistral AI", /\bmistral[_ ]?ai\b/i, 63],
    ["ibm", "IBM", /\bibm\b/i, 92],
    ["netflix", "Netflix", /\bnetflix\b/i, 60],
    ["oracle", "Oracle", /\boracle\b/i, 74],
  ];
  function hasTeamMention(bio) {
    const { companyText } = bioSignals(bio);
    return brands.some(([, , pattern]) => pattern.test(companyText));
  }
  function teamMentions(profiles, signals = profiles.map((p) => bioSignals(p.bio)), teams = []) {
    return brands
      .map(([key, label, pattern, size]) => ({
        key,
        label,
        size,
        count: teams.length
          ? +teams.some((t) => t.key === key)
          : signals.filter((s, i) => !profiles[i].protected && pattern.test(s.companyText)).length,
      }))
      .filter((b) => b.count);
  }
  const num = (n) => n.toLocaleString("en-US");
  function percent(n, d) {
    if (!d) return "0%";
    const value = ((100 * n) / d).toFixed(1);
    if (n > 0 && value === "0.0") return "<0.1%";
    if (n < d && value === "100.0") return ">99.9%";
    return value + "%";
  }
  // A link is only an input spelling for the account being analyzed. Never
  // follow it or accept links instead of handles in follower evidence.
  function profileHandle(input) {
    const raw = (input || "").trim();
    if (!raw) return "";
    const match = raw.match(
      /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([a-z0-9_]{1,15})\/?(?:[?#][^\s]*)?$/i,
    );
    if (
      match &&
      !/^(i|intent|share|home|explore|search|messages|notifications|settings|compose|login|signup|hashtag)$/i.test(
        match[1],
      )
    )
      return match[1];
    check(/^@?[A-Za-z0-9_]{1,15}$/.test(raw), "Supply an X handle or a direct X profile link.");
    return handle(raw);
  }
  function delegatedFocus(value) {
    return /^(?:surprise me|you (?:decide|choose|pick|know best)|(?:pick|choose|decide) for me|up to you|your call)[.!]?$/i.test(
      value?.trim() || "",
    );
  }
  function money(n, lower = false) {
    const [scale, suffix] = [
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
      [1, ""],
    ].find(([s]) => n >= s);
    const value = lower ? Math.floor((n * 100) / scale) / 100 : n / scale;
    return "$" + Number(value.toFixed(2)) + suffix + (lower ? "+" : "");
  }
  function check(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function handle(s) {
    const v = (s || "").trim().replace(/^@/, "");
    check(
      /^[A-Za-z0-9_]{0,15}$/.test(v),
      "Use an X handle of up to 15 letters, digits or underscores, without a URL.",
    );
    return v;
  }
  function link(s) {
    try {
      const url = new URL(s);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  function research(profiles, extra, demo, signals) {
    check(
      extra && typeof extra === "object" && !Array.isArray(extra),
      "Expected a highlights JSON object.",
    );
    check(
      Object.keys(extra).every((k) =>
        [
          "founders",
          "investors",
          "teams",
          "focus",
          "milestones",
          "works",
          "employer",
          "workplaces",
        ].includes(k),
      ),
      "Unknown highlights section.",
    );
    const publicHandles = researchHandles(profiles);
    const evidence = (u) =>
      link(u) && (demo || !/(^|\.)example\.(org|net|com)$/.test(new URL(u).hostname));
    function validate(section, nameField, amountField) {
      const seen = new Set(),
        people = new Set();
      const list = extra[section] ?? [];
      check(Array.isArray(list), section + " must be an array.");
      for (const [i, r] of list.entries()) {
        const line = section + " row " + (i + 1) + ". ";
        const h = handle(r?.handle).toLowerCase();
        check(
          publicHandles.has(h),
          line + "Match to a follower handle that is present and not flagged protected.",
        );
        check(evidence(r.roleSource), line + "Add a real HTTPS source for the role.");
        const key = section === "teams" && r.label !== undefined ? r.label : r[nameField];
        check(typeof key === "string" && key.trim(), line + "Supply " + nameField + ".");
        const unique = key.trim().normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
        check(!seen.has(unique), line + "Count each organization once.");
        seen.add(unique);
        if (section === "teams") {
          check(
            r.label !== undefined
              ? r.key === undefined && /^[\p{L}\p{N}][\p{L}\p{N} &-]{1,39}$/u.test(r.label)
              : brands.some(([k]) => k === key),
            line + "Unknown logo key.",
          );
          continue;
        }
        check(!people.has(h), line + "Use one organization per follower in each ranking.");
        people.add(h);
        check(evidence(r.source), line + "Supply a real HTTPS disclosure link.");
        check(
          /^\d{4}-\d{2}-\d{2}$/.test(r.asOf) &&
            Number.isFinite(Date.parse(r.asOf)) &&
            new Date(r.asOf).toISOString().slice(0, 10) === r.asOf &&
            Date.parse(r.asOf) <= Date.now(),
          line + "Supply a valid past or current asOf date (YYYY-MM-DD).",
        );
        check(
          Number.isSafeInteger(r[amountField]) && r[amountField] > 0,
          line + "Use positive whole US dollars.",
        );
        check(
          r.minimum === undefined || typeof r.minimum === "boolean",
          line + "minimum must be true or false.",
        );
        if (section === "founders") {
          check(
            typeof r.space === "string" &&
              r.space.trim() &&
              r.space.length <= 32 &&
              !/[@\n\r]/.test(r.space),
            line + "Use a short industry label (up to 32 characters).",
          );
        } else
          check(
            ["partner", "managing director"].includes(r.role),
            line + "Expected partner or managing director.",
          );
      }
      return list;
    }
    const allFounders = [...validate("founders", "company", "fundingUSD")].sort(
      (a, b) => b.fundingUSD - a.fundingUSD,
    );
    const founders = allFounders.slice(0, 5);
    const credits = extra.milestones ?? [];
    check(Array.isArray(credits) && credits.length <= 3, "Use up to three reviewed achievements.");
    const seen = new Set();
    const groups = extra.focus ? Focus.members(profiles, extra.focus) : [];
    const milestones = credits.map((item) => {
      const h = handle(item?.handle).toLowerCase();
      check(
        publicHandles.has(h) && !seen.has(h),
        "Use a distinct public follower per achievement.",
      );
      seen.add(h);
      check(
        evidence(item.roleSource) && evidence(item.source),
        "Supply HTTPS sources for the role and achievement.",
      );
      for (const [text, max] of [
        [item.field, 22],
        [item.fact, 64],
      ]) {
        check(
          typeof text === "string" &&
            text.trim() &&
            text.length <= max &&
            !/[@\r\n]|https?:|www\./i.test(text),
          "Use a short field and fact without links or handles.",
        );
      }
      const record = { field: item.field.trim(), fact: item.fact.trim() };
      if (item.group !== undefined) {
        const group = groups.find((g) => g.label === item.group);
        check(
          group?.rows.some(({ p }) => !p.protected && p.handle?.toLowerCase() === h),
          "This achievement must match a public follower in the selected group.",
        );
        record.group = group.label;
      }
      return record;
    });
    const Credits = typeof module !== "undefined" ? require("./credits") : globalThis.WrapCredits;
    const works = Credits.review(extra.works === undefined ? [] : extra.works, {
      groups,
      credits,
      publicHandles,
      handle,
      evidence,
      check,
      money,
      demo,
    });
    const Employers =
      typeof module !== "undefined" ? require("./employers") : globalThis.WrapEmployers;
    const employer =
      extra.employer === undefined ? null : Employers.reviewed(profiles, extra.employer);
    const vcs = validate("investors", "firm", "aumUSD");
    const teams = validate("teams", "key");
    function total(list, field) {
      if (!list.length) return null;
      const usd = list.reduce((sum, r) => sum + r[field], 0);
      check(Number.isSafeInteger(usd), "Total exceeds supported range.");
      return money(
        usd,
        list.some((r) => r.minimum),
      );
    }
    const logos = teamMentions(profiles, signals, teams);
    // Research coverage uses exact group membership, never a company name
    // or an occupation guessed from the account's display name.
    const missing = [];
    const organizationGroups = [];
    for (const group of groups) {
      const memberHandles = new Set(
        group.rows
          .filter(({ p }) => !p.protected && publicHandles.has(p.handle?.toLowerCase()))
          .map(({ p }) => p.handle.toLowerCase()),
      );
      const matches = (rows) => rows.some((r) => memberHandles.has(handle(r.handle).toLowerCase()));
      const hasOrganization =
        (/founder|entrepreneur/i.test(group.label) && matches(allFounders)) ||
        (/invest|venture|^VCs?$/i.test(group.label) && matches(vcs)) ||
        (/engineer|developer|research|design|programmer/i.test(group.label) && matches(teams));
      if (hasOrganization) organizationGroups.push(group.label);
      const reviewed =
        hasOrganization ||
        works.some((w) => w.group === group.label) ||
        milestones.some((a) => a.group === group.label) ||
        group.details.some?.((d) => d?.evidence?.length);
      if (!reviewed) missing.push(group.label);
    }
    return {
      founders: founders.map((r) => ({
        label: r.space.trim(),
        value: money(r.fundingUSD, r.minimum),
      })),
      investmentRoles: {
        partners: vcs.filter((r) => r.role === "partner").length,
        directors: vcs.filter((r) => r.role === "managing director").length,
      },
      milestones,
      ...(employer ? { employer } : {}),
      works,
      organizationGroups,
      needsResearch: missing,
      companyCount: allFounders.length,
      raisedAll: total(allFounders, "fundingUSD"),
      billionCompanies: allFounders.filter((r) => r.fundingUSD >= 1e9).length,
      nextFive:
        allFounders.length >= 10
          ? allFounders
              .slice(5, 10)
              .map((r) => ({ label: r.space.trim(), value: money(r.fundingUSD, r.minimum) }))
          : [],
      raisedTen: allFounders.length >= 10 ? total(allFounders.slice(0, 10), "fundingUSD") : null,
      disclosureDates: [...new Set([...vcs, ...allFounders].map((r) => r.asOf))].sort(),
      raised: total(founders, "fundingUSD"),
      aum: total(vcs, "aumUSD"),
      firms: vcs.length,
      logos,
      reviewed: teams.length > 0 && logos.length > 0,
      md: vcs.some((v) => v.role === "managing director"),
      partner: vcs.some((v) => v.role === "partner"),
    };
  }

  // Prefer comparisons with real separation and support on both sides.
  // Keep all raw matches in summary.json for auditing, including weak ones.
  function findings(focus, n) {
    if (!focus) return [];
    const candidates = [];
    for (const section of focus.sections) {
      const explicit = focus.details.filter((d) => d.group === section.label);
      const matches = [
        ...explicit,
        ...section.words.map((word) => ({
          ...word,
          group: section.label,
          base: section.count,
          checked: false,
          automatic: true,
        })),
      ];
      const used = new Set();
      for (const d of matches) {
        const topic = d.checked
          ? d.label
          : d.label
              .replace(/^(?:mentions?|says?|speak about|talks? about)\s+/i, "")
              .replace(/\s+mentions?$/i, "")
              .replace(/^["“]|["”]$/g, "")
              .trim();
        const id = topic.toLowerCase();
        if (!d.count || !topic || used.has(id)) continue;
        if (!d.checked) {
          if (d.automatic && !Topics.isSubject(topic)) continue;
          // Broad buzzwords and job-title fragments stay in the private counts.
          // A difference in word frequency alone is a poor story.
          if (
            /^(stack|full|end|him|hers?|them|their|ai|artificial intelligence|machine learning|ml|software|engineering|tech|startup[s]?|founders?|investors?|cofounders?|engineers?|entrepreneurs?|business|ceo|cto|developer[s]?|design|data|product|growth|marketing|content|creative|research|student[s]?|management|india|team|technology|tools|writing|making|consultant|companies|company|manager|designers?|entrepreneurship)$/i.test(
              topic,
            )
          )
            continue;
          if (
            (/actors?|actress|cinema/i.test(section.label) &&
              /^(films?|movies?|cinema|acting)$/.test(id)) ||
            (/singers?|musicians?|songwriters?/i.test(section.label) &&
              /^(music|songs?|singing)$/.test(id))
          )
            continue;
          if (
            /\b(past role|previous role|past job|former employer|name a|named a|job title)\b/i.test(
              topic,
            ) ||
            /^(?:founding|exploring|learning|former|ex|previously|building|past|work|working|job|role|bio|mentions?)$/i.test(
              topic,
            ) ||
            id.replace(/s$/, "") === section.label.toLowerCase().replace(/s$/, "")
          )
            continue;
          const other = n - d.base;
          if (d.base < 30 || other < 30 || d.count < 5 || !Number.isInteger(d.outside)) continue;
          const share = d.count / d.base,
            baseline = d.outside / other;
          const distinct = share - baseline >= 0.05 - 1e-12;
          const specific = !d.automatic && d.count >= 10 && share >= 0.01 && share >= 3 * baseline;
          if (!distinct && !specific) continue;
        }
        used.add(id);
        candidates.push({ ...d, label: topic });
      }
    }
    const score = (d) =>
      d.checked ? 3 : (d.automatic ? 0 : 1) + d.count / d.base - d.outside / (n - d.base);
    candidates.sort((a, b) => score(b) - score(a) || b.count - a.count);
    // Give each group a turn before repeating one. Never show the same
    // measured filter twice under different labels for the same group.
    const kept = [],
      seen = new Set();
    for (const d of candidates) {
      const key = [d.group, d.checked ? d.label : d.count, d.outside].join("|");
      if (!seen.has(key)) kept.push(d);
      seen.add(key);
    }
    return [
      ...kept.filter((d, i) => kept.findIndex((e) => e.group === d.group) === i),
      ...kept.filter((d, i) => kept.findIndex((e) => e.group === d.group) !== i),
    ];
  }

  function build(data, opts = {}) {
    const own = profileHandle(opts.handle);
    check(
      !own || !data.source || own.toLowerCase() === data.source.toLowerCase(),
      "This export belongs to a different handle.",
    );
    check(data.withBio > 0, "No bios found. Choose a profile export with descriptions.");
    const { profiles, protectedCount, total, withBio, duplicates, skipped, words, overlaps } = data;
    const demo = opts.demo === true;
    const signals = profiles.map((p) => bioSignals(p.bio));
    const extra = research(profiles, opts.highlights || {}, demo, signals);
    const lengths = profiles
      .filter((p) => p.bio)
      .map((p) => p.bio.split(/\s+/u).length)
      .sort((a, b) => a - b);
    const groups = [
      [1, 5],
      [6, 10],
      [11, 15],
      [16, 20],
      [21, Infinity],
    ].map(([lo, hi]) => ({
      label: (hi === Infinity ? "21+" : lo + "–" + hi) + " words",
      count: lengths.filter((l) => l >= lo && l <= hi).length,
    }));
    const writing = [
      ["Links", (p) => /https?:\/\/|www\./i.test(p.bio)],
      ["Mentions", (_, i) => signals[i].mentions.length > 0],
      ["Emoji", (p) => /\p{Extended_Pictographic}/u.test(p.bio)],
      ["Hashtags", (_, i) => /#[\p{L}\d_]+/u.test(signals[i].companyText)],
    ].map(([label, matches]) => ({ label, count: profiles.filter(matches).length }));
    const focus = opts.highlights?.focus ? Focus.summarize(profiles, opts.highlights.focus) : null;
    if (focus && !extra.reviewed) extra.logos = [];
    const themes = focus
      ? focus.sections.map(({ label, count }) => ({ label, count }))
      : data.themes.slice(0, 3);
    const date = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const result = {
      focus,
      fields: Fields.breakdown(profiles),
      topics: Topics.discover(profiles, opts.highlights?.focus || focus, [
        ...extra.milestones,
        ...extra.works.map((w) => ({ field: w.title })),
        ...extra.founders.map((f) => ({ field: f.label })),
      ]),
      handle: own || data.source,
      demo,
      date: demo ? "Fictional demo" : date,
      total,
      withBio,
      duplicates,
      skipped,
      protectedCount,
      themes,
      report: { themes: data.themes, keywords: words },
      words: words.slice(0, 5),
      overlaps: overlaps?.slice(0, 5) || [],
      groups,
      writing,
      median: (lengths[Math.floor((withBio - 1) / 2)] + lengths[Math.floor(withBio / 2)]) / 2,
      ...extra,
    };
    result.insights = findings(focus, withBio).filter(
      (d) => d.checked || !(extra.employer || extra.milestones.length || extra.works.length),
    );
    if (extra.milestones.length) {
      const order = themes.map((g) => g.label);
      const rank = (a) => (a.group && order.includes(a.group) ? order.indexOf(a.group) : 4);
      result.milestones.sort((a, b) => rank(a) - rank(b));
    }
    if (focus) focus.featured = result.insights[0] || null;
    return result;
  }

  const list = (items) => new Intl.ListFormat("en").format(items);
  const bios = (n) => num(n) + (n === 1 ? " bio" : " bios");
  const term = (w) => "“" + (/^[A-Z]+$/.test(w.label) ? w.label : w.label.toLowerCase()) + "”";
  const frequency = (w) => term(w) + " (" + num(w.count) + ")";

  function keywordLead(m, compact = false) {
    const [a, b, c] = m.words;
    if (!a) return "";
    const result = compact
      ? bios(a.count)
      : num(a.count) + " of the " + num(m.withBio) + " X follower bios I checked";
    if (b && a.count === b.count)
      return term(a) + " and " + term(b) + " each appeared in " + result + ".";
    const comparison = b
      ? " That’s more than " + frequency(b) + (c ? " or " + frequency(c) : "") + "."
      : "";
    return term(a) + " appeared in " + result + "." + comparison;
  }

  function overlapLine(m) {
    const top = m.overlaps[0];
    if (!top) return "";
    const names = top.label
      .split(" + ")
      .map((s) => (s === "AI" ? "AI" : s === "Creative" ? "creative work" : s.toLowerCase()));
    return bios(top.count) + " matched both the " + list(names) + " themes.";
  }

  // Prefer a direct comparison when both samples are large enough to make
  // percentages useful. A reviewed detail has no measured comparison group.
  function focusStory(m, short) {
    const d = m.focus.featured;
    const rest = d && m.withBio - d.base;
    const groups = [...m.themes].sort((a, b) => b.count - a.count);
    const compare =
      d &&
      !d.checked &&
      Number.isInteger(d.outside) &&
      d.base >= 10 &&
      rest >= 10 &&
      percent(d.count, d.base) !== percent(d.outside, rest);
    if (!compare) return "";
    const lines = [];
    if (short) {
      const counts = groups
        .filter((g) => g.count)
        .map((g) => g.label + " · " + percent(g.count, m.withBio));
      lines.push("Keyword matches across " + num(m.withBio) + " X bios\n" + counts.join("\n"));
    }
    if (compare) {
      const topic = d.label.replace(/\s+mentions?$/i, "");
      lines.push(
        percent(d.count, d.base) +
          " of bios in the " +
          d.group +
          " group matched “" +
          topic +
          "”, compared with " +
          percent(d.outside, rest) +
          " of the rest.",
      );
    }
    return lines.join("\n\n");
  }

  function withinGroup(focus) {
    const d = focus.featured;
    if (d) {
      const group = "“" + d.group + "”";
      const detail = "“" + d.label + "”";
      if (d.checked)
        return (
          "I could verify " +
          detail +
          " for " +
          num(d.count) +
          " of the " +
          num(d.base) +
          " " +
          group +
          " matches using public sources."
        );
      return (
        num(d.count) +
        " of the " +
        bios(d.base) +
        " matching " +
        group +
        " also matched " +
        detail +
        "."
      );
    }

    return "";
  }

  function researchGaps(m) {
    const labels = m.themes.map((t) => t.label).filter((name) => m.needsResearch.includes(name));
    if (!labels.length) return "";
    return (
      "Still missing a verified highlight for " +
      list(labels) +
      ". Check other candidates or choose a different achievement before sharing."
    );
  }

  // Show one next step privately, never a speculative upgrade in the wrap.
  function qualityAdvice(m) {
    if (m.skipped || m.withBio < m.total / 2)
      return "Check coverage first. Some rows were skipped or most profiles have no bio. Review the export and description column before doing more research.";
    if (researchGaps(m)) return researchGaps(m) + " A model change cannot supply missing evidence.";
    if (
      !m.raised &&
      !m.aum &&
      !m.reviewed &&
      !m.employer &&
      !m.milestones.length &&
      !m.works.length &&
      !m.insights.some((d) => d.checked)
    )
      return "Only bio text has been analyzed. Verify public credits or organization records before claiming achievements.";
    return "If the draft still misses a strong verified fact, try a second edit with the same approved facts. A higher-reasoning GPT model in Codex or Claude Opus in Claude Code is optional. Keep raw profiles private.";
  }

  function fundingLine(m) {
    if (!m.raised) return "";
    const opening = Story.financeLine(m) + " in total";
    return (
      opening +
      (m.companyCount > 5
        ? ", including " + m.raised + " for the top five among those checked."
        : ".")
    );
  }

  function creditLine(item, includeFact = true) {
    const w = item.work;
    if (!w) return item.fact;
    return [
      w.title,
      w.context,
      (includeFact || !Story.mentionsMetric(w)) && Story.measurement(w),
      w.year,
      includeFact && !w.metric && !item.standalone && item.fact,
      w.index,
      w.metric && Story.asOf(w),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function sentence(text) {
    return /[.?!…]$/.test(text) ? text : text + ".";
  }
  // Both drafts open with the same story as the graphic. Keep the fictional
  // disclosure first. The lead is then omitted from all secondary bullets.
  function opening(m, plan, full = false) {
    if (m.chosenFinding) return withinGroup(m.focus);
    if (!plan.headline || m.bottom === "comparisons") return "";
    if (plan.collection && !plan.ranked) return sentence(plan.headline);
    if (plan.lead) {
      if (plan.lead.standalone || plan.ranked)
        return "Work by my X followers\n" + creditLine(plan.lead);
      return sentence(plan.lead.fact);
    }
    if (!m.raised && m.aum) return investorLine(m, full);
    return m.raised ? fundingLine(m) : sentence(plan.headline);
  }

  function investorLine(m, full = false) {
    if (!m.aum) return "";
    if (m.firms === 1) {
      const role = m.md ? "managing director" : "partner";
      const amount = full ? "with " + m.aum + " in assets under management" : "managing " + m.aum;
      return "A " + role + " at a VC firm " + amount + " follows me.";
    }
    const roles = m.md && m.partner ? "Investors" : m.md ? "Managing directors" : "Partners";
    return (
      roles +
      " from " +
      num(m.firms) +
      " VC firms follow me. " +
      (full
        ? "Those firms report a combined " + m.aum + " in assets under management."
        : "Their firms manage " + m.aum + " combined.")
    );
  }

  // Reserve two units per non-ASCII code point, even for punctuation and emoji sequences.
  function fitsPost(text) {
    const padded = text.replace(/(?:[\p{L}\d-]+\.)+[\p{L}]{2,}/gu, (domain) =>
      domain.padEnd(23, " "),
    );
    return Array.from(padded).reduce((n, ch) => n + (ch.codePointAt(0) < 128 ? 1 : 2), 0) <= 280;
  }

  function caption(m) {
    const lines = m.demo ? ["Fictional demo"] : [];
    function add(line) {
      if (!line || !fitsPost([...lines, line].join("\n\n"))) return false;
      lines.push(line);
      return true;
    }
    const plan = Story.plan(m);
    if (plan.headline || m.chosenFinding) {
      const { lead, rest } = plan;
      const first = opening(m, plan);
      const opened = add(first);
      if (!opened && lead) add(lead.fact);
      const supporting =
        lead &&
        ((plan.collection && !plan.ranked) || (lead.work && !lead.standalone && !plan.ranked))
          ? [lead, ...rest]
          : rest;
      const stories = supporting.filter((item) => item.work || !first.includes(item.fact));
      if (!first || lead || m.chosenFinding) add(fundingLine(m));
      for (let count = Math.min(3, stories.length); count > 0; count--) {
        const facts = stories
          .slice(0, count)
          .map((item) => "• " + creditLine(item, !first.includes(item.fact)))
          .join("\n");
        if (
          add((first.startsWith("Work by my X followers") ? "" : "Among my X followers\n") + facts)
        )
          break;
      }
      if (!first || lead || m.raised || m.chosenFinding) add(investorLine(m));
      if (m.logoBasis === "bios" && !m.employer && m.logos.length >= 2) {
        add(
          "My followers’ workplaces include " +
            list(m.logos.slice(0, 3).map((t) => t.label)) +
            " according to " +
            (m.hasReviewedRoles ? "public bios and reviewed roles." : "their bios."),
        );
      }
      if (m.reviewed) {
        const teams = m.logos.map((l) => l.label);
        add("People working at " + list(teams) + " follow me on X.") ||
          add("I found followers working at " + list(teams.slice(0, 3)) + ".");
      }
      if (lines.length > Number(m.demo)) return lines.join("\n\n");
    }
    if (m.focus && !add(focusStory(m, true))) {
      const header =
        "I searched " +
        num(m.withBio) +
        " X follower " +
        (m.withBio === 1 ? "bio" : "bios") +
        (m.themes.length === 1 ? " for one group." : " for these groups.");
      const groups = m.themes
        .filter((t) => t.count)
        .map((t) => t.label + " · " + num(t.count) + " (" + percent(t.count, m.withBio) + ")");
      const missing = m.themes.filter((t) => !t.count).map((t) => t.label);
      if (missing.length) groups.push("No matches for " + list(missing) + ".");
      const compact = m.themes.map((t) => t.label + " · " + num(t.count));
      const detail = withinGroup(m.focus);
      const body =
        m.themes.length === 1 && !missing.length
          ? "I searched " +
            bios(m.withBio) +
            " from my X followers. " +
            num(m.themes[0].count) +
            " matched “" +
            m.themes[0].label +
            "” (" +
            percent(m.themes[0].count, m.withBio) +
            ")."
          : header + "\n\n" + groups.join("\n");
      const brief =
        "Matches in " + bios(m.withBio) + " from my X followers\n\n" + compact.join("\n");
      const choices = detail ? [body + "\n\n" + detail, brief + "\n\n" + detail] : [];
      if (![...choices, body, brief].some(add))
        add(bios(m.focus.total) + " matched my search across " + bios(m.withBio) + " from X.");
    } else if (!m.focus && !add(keywordLead(m))) {
      add(
        "I found " +
          bios(m.withBio) +
          " across " +
          num(m.total) +
          (m.total === 1 ? " X follower profile." : " X follower profiles."),
      );
    }
    add(fundingLine(m));
    add(investorLine(m));
    if (!m.focus && !m.raised && !m.aum) {
      if (!add(overlapLine(m)) && m.themes.length) {
        const t = m.themes[0];
        add(bios(t.count) + " matched “" + t.label + "” (" + percent(t.count, m.withBio) + ").");
      }
      if (!m.themes.length && !m.words.length)
        add("Median bio length was " + num(m.median) + (m.median === 1 ? " word." : " words."));
    }
    return lines.join("\n\n");
  }

  function fullPost(m) {
    const lines = m.demo ? ["Fictional demo"] : [];
    const plan = Story.plan(m);
    const first = opening(m, plan, true);
    if (first) lines.push(first);
    const sample =
      "I checked " +
      num(m.total) +
      (m.total === 1 ? " X follower profile" : " X follower profiles");
    lines.push(sample + " and found " + bios(m.withBio) + ".");
    if (m.raised)
      lines.push(
        (first === fundingLine(m) ? "" : fundingLine(m) + "\n") +
          (m.companyCount >= 5 ? "Top five by funding among those checked\n" : "") +
          m.founders.map((t) => "• " + t.label + " · " + t.value).join("\n"),
      );
    if (m.raisedTen)
      lines.push(
        "Companies 6–10 by funding among those checked\n" +
          m.nextFive.map((t) => "• " + t.label + " · " + t.value).join("\n") +
          "\nTop ten combined · " +
          m.raisedTen,
      );
    if (m.aum && (!first || plan.lead || m.raised || m.chosenFinding))
      lines.push(investorLine(m, true));
    const remaining = Story.stories(m).filter(
      (item) => !item.standalone && first !== sentence(item.fact),
    );
    if (remaining.length)
      lines.push(
        "Some of the people who follow me\n" +
          remaining.map((i) => "• " + i.field + " · " + i.fact).join("\n"),
      );
    const works = m.works.filter(
      (w) => w !== plan.lead?.work || !first.endsWith(creditLine(plan.lead)),
    );
    if (works.length)
      lines.push(
        "Selected credits\n" +
          works
            .map(
              (w) =>
                "• " +
                [w.title, Story.source(w), !Story.mentionsMetric(w) && Story.measurement(w)]
                  .filter(Boolean)
                  .join(" · "),
            )
            .join("\n"),
      );
    if (!m.focus && m.words.length) lines.push(keywordLead(m, true));
    if (m.focus) {
      const story = m.chosenFinding ? "" : focusStory(m, false);
      if (story) lines.push(story);

      for (const g of m.focus.sections) {
        if (!g.count) continue;
        const bullets = [
          g.label + " · " + bios(g.count) + " (" + percent(g.count, m.withBio) + ")",
        ];
        for (const d of m.insights
          .filter(
            (d) => d.group === g.label && (!(story || m.chosenFinding) || d !== m.focus.featured),
          )
          .slice(0, 1))
          bullets.push(
            "• " +
              d.label +
              " · " +
              (d.checked
                ? num(d.count) + " confirmed in public sources"
                : num(d.count) + (d.count === 1 ? " matching bio" : " matching bios")),
          );
        const words = g.words.filter(
          (w) => !m.insights.some((d) => d.group === g.label && d.label === w.label),
        );
        if (
          words.length &&
          !m.employer &&
          !m.milestones.length &&
          !m.works.length &&
          !m.reviewed &&
          !m.raised &&
          !m.aum
        )
          bullets.push(
            "• " +
              (words.length === 1 ? "Recurring word" : "Recurring words") +
              " · " +
              list(words.map(frequency)),
          );
        lines.push(bullets.join("\n"));
      }
    } else {
      if (m.themes.length) {
        lines.push(
          "Themes in the bios\n" +
            m.themes
              .map(
                (t) =>
                  "• " + t.label + " · " + bios(t.count) + " (" + percent(t.count, m.withBio) + ")",
              )
              .join("\n"),
        );
      }
      if (m.overlaps.length) lines.push(overlapLine(m));
      else if (!m.words.length)
        lines.push(
          "Median bio length was " + num(m.median) + (m.median === 1 ? " word." : " words."),
        );
    }
    if (m.logos.length)
      lines.push(
        (m.logoBasis === "bios"
          ? m.hasReviewedRoles
            ? "Public bios and reviewed roles link followers to "
            : "Followers describe working at "
          : m.reviewed
            ? "I found public profiles linking followers to roles at "
            : "Follower bios also mention ") +
          list(m.logos.map((l) => l.label)) +
          ".",
      );
    const notes = [];
    if (m.focus || m.themes.length || (m.logos.length && !m.reviewed))
      notes.push("Bio matches can reflect interests and past work as well as current roles.");
    if (m.demo) notes.push("All profiles, affiliations and figures in this demo are fictional.");
    else if (m.raised || m.aum)
      notes.push("Funding and asset figures are rounded. Disclosure dates can vary.");
    if (notes.length) lines.push(notes.join(" "));
    return lines.join("\n\n");
  }
  // Only rearrange real findings. A choice never changes the underlying counts.
  function customize(m, { lead, spotlight, omit, chart, bottom, wordShare } = {}) {
    if (lead !== undefined) {
      const selected = Story.stories(m).find(
        (item) => item.group && item.group.toLowerCase() === lead.trim().toLowerCase(),
      );
      check(selected, "Choose a group with a reviewed achievement or work for --lead.");
      m.lead = selected.group;
    }
    const options = m.insights.slice(0, 5);
    if (omit !== undefined) {
      check(/^[1-5](,[1-5])*$/.test(omit), "Use the highlight numbers, for example --omit 1,3.");
      const removed = omit.split(",").map((n) => options[n - 1]);
      check(removed.every(Boolean), "Choose a highlight to omit from this preview.");
      check(
        spotlight === undefined || !removed.includes(options[spotlight - 1]),
        "Cannot omit and spotlight the same highlight.",
      );
      m.insights = m.insights.filter((d) => !removed.includes(d));
      for (const section of m.focus.sections) {
        section.words = section.words.filter(
          (word) =>
            !removed.some(
              (d) =>
                d.group === section.label && d.label.toLowerCase() === word.label.toLowerCase(),
            ),
        );
      }
      m.focus.featured = m.insights[0] || null;
    }
    if (spotlight !== undefined) {
      check(
        /^[1-5]$/.test(spotlight) && options[Number(spotlight) - 1],
        "Choose a numbered highlight from the preview for these groups.",
      );
      const [first] = m.insights.splice(m.insights.indexOf(options[Number(spotlight) - 1]), 1);
      m.insights.unshift(first);
      m.chosenFinding = true;
      m.focus.featured = first;
    }
    if (chart) {
      check(["themes", "pairs"].includes(chart), "Use themes or pairs for the chart.");
      m.chart = chart;
    }
    if (bottom) {
      check(
        ["words", "comparisons", "milestones", "teams", "fields", "topics"].includes(bottom),
        "Choose a valid bottom section.",
      );
      if (bottom === "topics")
        check(m.topics?.length >= 2, "At least two distinct recurring topics are needed.");
      if (bottom === "fields") check(m.fields.slices.length > 1, "No field breakdown available.");
      if (bottom === "teams")
        check(
          m.reviewed || m.logoBasis === "bios",
          "No workplace logos available. Review the workplace matches and domains first.",
        );
      if (bottom === "milestones") check(m.milestones.length, "Supply verified milestones first.");
      if (bottom === "words")
        check(
          Story.plan(m).headline && !m.chosenFinding
            ? m.words.length
            : m.focus?.sections.some((g) => g.words.length),
          "No group keywords available.",
        );
      if (bottom === "comparisons")
        check(
          m.insights.length >= (m.raised && (m.aum || m.capital) ? 1 : 2),
          "No additional comparisons available.",
        );
      m.bottom = bottom;
    }
    if (wordShare) m.wordShare = true;
    return m;
  }
  const api = {
    build,
    profileHandle,
    delegatedFocus,
    researchGaps,
    qualityAdvice,
    customize,
    caption,
    fullPost,
    percent,
    num,
    hasTeamMention,
    teamMentions,
    bundledTeams: brands.map(([key, label, , size]) => ({ key, label, size })),
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.WrapModel = api;
})();
