// Produce a small, shareable model. Private records and research links stay local.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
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
  function research(profiles, extra, demo) {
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
          : profiles.filter((p) => !p.protected && pattern.test(p.bio.replace(/https?:\/\/\S+/gi, " ")))
              .length,
      }))
      .filter((b) => b.count);
    return {
      founders: founders.map((r) => ({ label: r.space.trim(), value: money(r.fundingUSD, r.minimum) })),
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
    const extra = research(profiles, opts.highlights || {}, demo);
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
      ["Links", /https?:\/\/|www\./i],
      ["Mentions", /@[a-z_0-9]+/i],
      ["Emoji", /\p{Extended_Pictographic}/u],
      ["Hashtags", /#[\p{L}\d_]+/u],
    ].map(([label, re]) => ({
      label,
      count: profiles.filter((p) => re.test(p.bio)).length,
    }));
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
      words: words.slice(0, 5),
      overlaps: overlaps?.slice(0, 5) || [],
      groups,
      writing,
      median: (lengths[Math.floor((withBio - 1) / 2)] + lengths[Math.floor(withBio / 2)]) / 2,
      ...extra,
    };
    return result;
  }

  function caption(m) {
    const lines = [
      (m.demo ? "Fictional demo · " : "") + "I looked at " + num(m.total) + " of my X followers.",
    ];
    if (m.focus) {
      lines.push(
        "Among " +
          num(m.withBio) +
          " bios\n" +
          m.themes
            .map((t) => t.label + " · " + num(t.count) + " (" + percent(t.count, m.withBio) + ")")
            .join("\n"),
      );
      const best = m.focus.featured;
      if (best)
        lines.push(
          best.group +
            " · " +
            best.label +
            " — " +
            num(best.count) +
            " of " +
            num(best.base) +
            (best.checked ? " verified" : " bios"),
        );
    }
    if (!m.focus && m.words.length)
      lines.push(
        "The top keyword in their bios? “" +
          m.words[0].label +
          "” (" +
          num(m.words[0].count) +
          " bios).",
      );
    if (m.raised)
      lines.push(
        m.founders.length === 1
          ? "One follower’s company raised " + m.raised + "."
          : "The top " + m.founders.length + " founders’ companies raised " + m.raised + " combined.",
      );
    if (m.aum)
      lines.push(
        m.firms === 1
          ? "One investor follows me from a VC firm managing " + m.aum + "."
          : "Investors from " + m.firms + " VC firms managing " + m.aum + " combined follow me.",
      );
    if (!m.focus && !m.raised && m.overlaps.length)
      lines.push(
        "The most common pairing? " + m.overlaps[0].label + " (" + num(m.overlaps[0].count) + " bios).",
      );
    if (!m.focus && !m.aum && m.themes.length)
      lines.push(
        percent(m.themes[0].count, m.withBio) +
          " of bios mention " +
          m.themes[0].label.toLowerCase() +
          ".",
      );
    lines.push("What should I look for next?");
    while (lines.join("\n\n").length > 275 && lines.length > 1) lines.pop();
    return lines.join("\n\n");
  }
  function fullPost(m) {
    const lines = [
      (m.demo ? "Fictional demo · " : "") +
        "I got curious about who follows me on X. I looked at " +
        num(m.total) +
        " profiles, including " +
        num(m.withBio) +
        " with bios.",
    ];
    if (m.focus) {
      lines.push(
        "I looked for " +
          new Intl.ListFormat("en").format(m.focus.sections.map((g) => g.label.toLowerCase())) +
          ". " +
          num(m.focus.total) +
          " bios matched at least one group.",
      );
      for (const g of m.focus.sections) {
        const bullets = [
          g.label + " · " + num(g.count) + " bios (" + percent(g.count, m.withBio) + ")",
        ];
        for (const d of m.focus.details.filter((d) => d.group === g.label)) {
          bullets.push(
            "• " +
              d.label +
              " · " +
              num(d.count) +
              (d.checked
                ? " confirmed in public sources"
                : d.count === 1
                  ? " matching bio"
                  : " matching bios"),
          );
        }
        if (g.words.length)
          bullets.push(
            "• Top keywords include " +
              g.words.map((w) => w.label + " (" + num(w.count) + ")").join(", ") +
              ".",
          );
        lines.push(bullets.join("\n"));
      }
    } else if (m.themes.length) {
      lines.push(
        "The most common themes overlapped.\n" +
          m.themes.map((t) => "• " + t.label + " · " + percent(t.count, m.withBio)).join("\n"),
      );
    }
    if (m.words.length)
      lines.push(
        "“" +
          m.words[0].label +
          "” was the most common keyword. It appeared in " +
          num(m.words[0].count) +
          " bios.",
      );
    if (m.raised)
      lines.push(
        (m.founders.length === 1
          ? "One founder’s company raised "
          : "The " +
            m.founders.length +
            " highest company funding totals I could document add up to ") +
          m.raised +
          ".\n" +
          m.founders.map((t) => "• " + t.label + " · " + t.value).join("\n"),
      );
    if (m.aum)
      lines.push(
        "Investors who follow me represent " +
          m.firms +
          " VC " +
          (m.firms === 1 ? "firm" : "firms") +
          " reporting " +
          m.aum +
          " in assets under management.",
      );
    if (m.logos.length)
      lines.push(
        (m.reviewed ? "People who follow me work at " : "I also spotted mentions of ") +
          m.logos.map((l) => l.label).join(", ") +
          ".",
      );
    lines.push("What else would you be curious to know?");
    return lines.join("\n\n");
  }
  const api = { build, caption, fullPost, percent, num };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.WrapModel = api;
})();
