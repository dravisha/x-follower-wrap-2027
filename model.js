// Produce a small, shareable model. Private records and research links stay local.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const { bioSignals } = typeof module !== "undefined" ? require("./analysis.js") : globalThis.WrapData;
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
  const num = (n) => n.toLocaleString("en-US");
  const percent = (n, d) => (d ? ((100 * n) / d).toFixed(1) + "%" : "0%");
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
    check(/^[A-Za-z0-9_]{0,15}$/.test(v), "Use an X handle without a URL.");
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
      Object.keys(extra).every((k) => ["founders", "investors", "teams", "focus"].includes(k)),
      "Unknown highlights section.",
    );
    const publicHandles = new Set(
      profiles.filter((p) => !p.protected && p.handle).map((p) => p.handle.toLowerCase()),
    );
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
        const key = r[nameField];
        check(typeof key === "string" && key.trim(), line + "Supply " + nameField + ".");
        const unique = key.trim().normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
        check(!seen.has(unique), line + "Count each organization once.");
        seen.add(unique);
        if (section === "teams") {
          check(
            brands.some(([k]) => k === key),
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
    const founders = [...validate("founders", "company", "fundingUSD")]
      .sort((a, b) => b.fundingUSD - a.fundingUSD)
      .slice(0, 5);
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
    const logos = brands
      .map(([key, label, pattern, size]) => ({
        key,
        label,
        size,
        count: teams.length
          ? +teams.some((t) => t.key === key)
          : signals.filter((s, i) => !profiles[i].protected && pattern.test(s.companyText)).length,
      }))
      .filter((b) => b.count);
    return {
      founders: founders.map((r) => ({ label: r.space.trim(), value: money(r.fundingUSD, r.minimum) })),
      investmentRoles: {
        partners: vcs.filter((r) => r.role === "partner").length,
        directors: vcs.filter((r) => r.role === "managing director").length,
      },
      disclosureDates: [...new Set([...vcs, ...founders].map((r) => r.asOf))].sort(),
      raised: total(founders, "fundingUSD"),
      aum: total(vcs, "aumUSD"),
      firms: vcs.length,
      logos,
      reviewed: teams.length > 0,
      md: vcs.some((v) => v.role === "managing director"),
      partner: vcs.some((v) => v.role === "partner"),
    };
  }

  function build(data, opts = {}) {
    const own = handle(opts.handle);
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
    const [first, second] = groups;
    const near = second && second.count >= 10 && first.count - second.count === 1;
    const compare =
      d &&
      !d.checked &&
      Number.isInteger(d.outside) &&
      d.base >= 10 &&
      rest >= 10 &&
      percent(d.count, d.base) !== percent(d.outside, rest);
    if (!compare && !near) return "";
    const lines = [];
    if (near) lines.push("A single bio separated the two biggest groups I looked for.");
    if (short) {
      const counts = groups.map((g) => g.label + " · " + num(g.count));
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
    if (focus.overlap) return bios(focus.overlap) + " matched more than one group.";
    if (focus.total && focus.sections.length > 1) return "No bio matched more than one group.";
    return "";
  }

  function fundingLine(m) {
    if (!m.raised) return "";
    const n = m.founders.length;
    return n === 1
      ? "One follower’s company raised " + m.raised + "."
      : n + " companies founded by people who follow me raised " + m.raised + " in total.";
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
    const padded = text.replace(/(?:[\p{L}\d-]+\.)+[\p{L}]{2,}/gu, (domain) => domain.padEnd(23, " "));
    return Array.from(padded).reduce((n, ch) => n + (ch.codePointAt(0) < 128 ? 1 : 2), 0) <= 280;
  }

  function caption(m) {
    const lines = m.demo ? ["Fictional demo"] : [];
    function add(line) {
      if (!line || !fitsPost([...lines, line].join("\n\n"))) return false;
      lines.push(line);
      return true;
    }
    if (m.focus && !add(focusStory(m, true))) {
      const header =
        "I searched " +
        num(m.withBio) +
        " X follower " +
        (m.withBio === 1 ? "bio" : "bios") +
        (m.themes.length === 1 ? " for one group." : " for these groups.");
      const groups = m.themes.map(
        (t) => t.label + " · " + num(t.count) + " (" + percent(t.count, m.withBio) + ")",
      );
      const compact = m.themes.map((t) => t.label + " · " + num(t.count));
      const detail = withinGroup(m.focus);
      const body =
        m.themes.length === 1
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
      const brief = "Matches in " + bios(m.withBio) + " from my X followers\n\n" + compact.join("\n");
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
    const sample =
      "I checked " + num(m.total) + (m.total === 1 ? " X follower profile" : " X follower profiles");
    lines.push(sample + " and found " + bios(m.withBio) + ".");
    if (!m.focus && m.words.length) lines.push(keywordLead(m, true));
    if (m.focus) {
      const story = focusStory(m, false);
      if (story) lines.push(story);
      if (m.focus.sections.length > 1)
        lines.push(
          bios(m.focus.total) +
            " matched at least one group. " +
            (m.focus.overlap
              ? num(m.focus.overlap) + " matched more than one."
              : "No bio matched more than one."),
        );
      for (const g of m.focus.sections) {
        const bullets = [g.label + " · " + bios(g.count) + " (" + percent(g.count, m.withBio) + ")"];
        for (const d of m.focus.details.filter((d) => d.group === g.label))
          bullets.push(
            "• " +
              d.label +
              " · " +
              (d.checked
                ? num(d.count) + " confirmed in public sources"
                : num(d.count) + (d.count === 1 ? " matching bio" : " matching bios")),
          );
        if (g.words.length)
          bullets.push(
            "• " +
              (g.words.length === 1 ? "Recurring word" : "Recurring words") +
              " · " +
              list(g.words.map(frequency)),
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
        lines.push("Median bio length was " + num(m.median) + (m.median === 1 ? " word." : " words."));
    }
    if (m.raised)
      lines.push(
        fundingLine(m) + "\n" + m.founders.map((t) => "• " + t.label + " · " + t.value).join("\n"),
      );
    if (m.aum) lines.push(investorLine(m, true));
    if (m.logos.length)
      lines.push(
        (m.reviewed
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
  const api = { build, caption, fullPost, percent, num, hasTeamMention };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.WrapModel = api;
})();
