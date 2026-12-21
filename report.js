// The same local, printable report serves browser users and the headless CLI.
// Only aggregate fields reach the report. Never treat source text as HTML.
globalThis.WrapReport = (() => {
  const { num, percent } = WrapModel;
  function add(target, tag, value, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = String(value).replace(/[–—]/g, "-");
    target.appendChild(el);
    return el;
  }
  const box = (p, cls) => add(p, "div", null, cls);
  const para = (p, s, cls) => add(p, "p", s, cls);
  const share = (n, d) => (d ? percent(n, d) : "N/A");
  const label = (n, singular, plural = singular + "s") => num(n) + " " + (n === 1 ? singular : plural);
  function section(p, name) {
    const b = box(p, "block");
    add(b, "h2", name);
    return b;
  }
  function metrics(p, items) {
    const group = box(p, "metrics");
    for (const [n, description] of items) {
      const item = box(group, "metric");
      add(item, "b", n);
      add(item, "span", description);
    }
  }
  function row(p, name, value, part, cls = "line") {
    const r = box(p, cls);
    add(r, "span", name);
    add(r, "span", value, "value");
    if (part != null) add(r, "span", part, "share");
    return r;
  }
  function distribute(p, title, items, denom, head = "Term", bars = false) {
    const b = section(p, title);
    if (!items.length) {
      para(b, "No matches in this sample.");
      return b;
    }
    row(b, head, "Bios", "Share", "line key");
    for (const t of items) {
      const r = row(b, t.label, num(t.count), share(t.count, denom));
      if (bars) {
        const bar = document.createElement("progress");
        bar.max = denom;
        bar.value = t.count;
        bar.setAttribute("aria-hidden", "true");
        r.insertBefore(bar, r.children[1]);
      }
    }
    return b;
  }
  function note(p, title, s) {
    box(p, "fill");
    const b = box(p, "method");
    add(b, "h3", title);
    para(b, s);
  }
  function render(m) {
    const root = document.getElementById("wrap-report");
    root.replaceChildren();
    const pages = [];
    const N = m.withBio;
    const page = (title, intro) => {
      const p = add(root, "article", null, "sheet");
      pages.push(p);
      const header = add(p, "header");
      add(header, "span", (m.handle ? "@" + m.handle + "   /   " : "") + "X Follower Wrap");
      add(header, "span", m.demo ? "Fictional demo" : m.date);
      add(p, "h1", title);
      para(p, intro, "lead");
      return p;
    };
    const t = m.report.themes;
    const first = t[0];
    const top = first
      ? num(first.count) +
        " of " +
        num(N) +
        " nonempty bios matched the most common theme, " +
        first.label +
        "."
      : "No bios matched the eight standard themes. Custom terms can reveal interests outside these categories.";
    let p = page("Who follows me on X?", top);
    metrics(p, [
      [num(m.total), "Profiles analyzed"],
      [num(N), "Profiles with a bio"],
      [share(N, m.total), "Bio coverage"],
    ]);
    if (first) {
      distribute(p, "Themes in follower bios", t, N, "Topic", true);
      para(
        p,
        "A bio can match several themes. The bars show each theme’s share of all nonempty bios.",
        "note",
      );
    } else {
      distribute(p, "How long are the bios?", m.groups, N, "Length", true);
    }
    if (m.overlaps.length) {
      const pair = m.overlaps[0];
      para(
        p,
        "The most frequent pairing was " +
          pair.label +
          ". It appeared in " +
          label(pair.count, "bio") +
          " (" +
          share(pair.count, N) +
          ").",
        "finding",
      );
    } else if (m.words.length) {
      para(
        p,
        "“" +
          m.words[0].label +
          "” was the most frequent keyword. It appeared in " +
          num(m.words[0].count) +
          " bios.",
        "finding",
      );
    }
    note(
      p,
      "What the export covers",
      num(m.total - N) +
        " profiles had no bio. The importer merged " +
        label(m.duplicates, "duplicate row") +
        " and skipped " +
        label(m.skipped, "unsuccessful row") +
        ". " +
        num(m.protectedCount) +
        " profiles carried a protected flag. The sample can differ from the live follower count.",
    );
    const words = m.report.keywords.slice(0, 10);
    const a = words[0],
      b = words[1];
    const line =
      a && b && a.count > b.count
        ? "“" +
          a.label +
          "” appeared in " +
          num(a.count) +
          " bios, " +
          num(a.count - b.count) +
          " more than “" +
          b.label +
          "”."
        : a
          ? "“" +
            a.label +
            "” appeared in " +
            num(a.count) +
            " bios. Each bio contributes at most one mention per word."
          : "No keyword appeared in two separate bios after filtering. The breakdown below covers all available bios.";
    p = page("What the bios say", line);
    const cols = box(p, "columns");
    distribute(cols, "Common keywords", words, N, "Word");
    distribute(cols, "Overlapping themes", m.overlaps, N, "Pair");
    const second = box(p, "columns");
    distribute(second, "Words per bio", m.groups, N, "Length");
    distribute(second, "Writing habits", m.writing, N, "Contains");
    note(
      p,
      "How to read the counts",
      "The median bio has " +
        label(m.median, "word") +
        ". Each percentage uses " +
        label(N, "nonempty bio") +
        ". Keyword counts exclude links, account handles and common filler words. The standard rules focus on English. A mention can describe an interest, a previous job or a current role.",
    );
    if (m.focus) {
      const focus = m.focus;
      p = page(
        "A closer look",
        num(focus.total) +
          " of " +
          num(N) +
          " bios matched at least one selected group. " +
          num(focus.overlap) +
          " matched two or more.",
      );
      distribute(p, "Groups selected for this wrap", focus.sections, N, "Group", true);
      if (focus.details.length) {
        const d = section(p, "What stands out in each group");
        const detailRow = (vals, cls) => {
          const line = box(d, "line detail " + cls);
          vals.forEach((txt, i) => add(line, "span", txt, ["", "", "value", "share"][i]));
        };
        detailRow(["Group / detail", "Matches", "In group", "Other bios"], "key");
        for (const x of focus.details) {
          detailRow(
            [
              x.group + " / " + x.label + (x.checked ? "*" : ""),
              num(x.count) + " of " + num(x.base),
              share(x.count, x.base),
              x.checked ? "N/A" : share(x.outside, N - x.base),
            ],
            "",
          );
        }
        para(
          d,
          "“Other bios” shows how often the same terms appear outside that group." +
            (focus.details.some((x) => x.checked)
              ? " *Counts from reviewed public sources are minimums."
              : ""),
          "note",
        );
      }
      const d = focus.featured;
      if (
        d &&
        !d.checked &&
        d.base >= 30 &&
        N - d.base >= 30 &&
        d.group.length + d.label.length <= 38 &&
        Math.abs(d.count / d.base - d.outside / (N - d.base)) >= 0.05
      ) {
        para(
          p,
          d.label +
            " · " +
            share(d.count, d.base) +
            " in the " +
            d.group +
            " group, compared with " +
            share(d.outside, N - d.base) +
            " in the remaining bios.",
          "finding",
        );
      }
      const keys = section(p, "Keywords by group");
      for (const g of focus.sections) {
        const line = box(keys, "group");
        add(line, "h3", g.label);
        para(
          line,
          g.words.map((w) => w.label + " (" + num(w.count) + ")").join("    ·    ") ||
            "No repeated keywords.",
        );
      }
      note(
        p,
        "How groups were selected",
        "A bio matches a group if it contains any selected term. Groups can overlap. " +
          (focus.details.some((d) => d.automatic)
            ? "The report highlights common keywords at least five percentage points more frequent in a group than outside it."
            : "A detail can include several related terms. Keyword counts use individual words. Small samples can produce large percentage swings."),
      );
    }
    if (m.raised || m.aum || m.logos.length) {
      const rich = m.raised || m.aum;
      p = page(
        rich ? "Companies and capital" : m.reviewed ? "Teams in the audience" : "Company mentions",
        rich
          ? "Company funding tracks money raised by startups. Assets under management describe the investment firms represented in this sample."
          : m.reviewed
            ? "The research file identifies current team affiliations for followers in this export."
            : "This comparison covers ten technology companies. Bios can mention a company for many reasons, including previous jobs or interest in a product.",
      );
      const values = [];
      if (m.raised)
        values.push([m.raised, "Funding across " + label(m.founders.length, "company", "companies")]);
      if (m.aum) values.push([m.aum, "Assets at " + label(m.firms, "VC firm")]);
      if (values.length) metrics(p, values);
      if (m.raised) {
        const fund = section(p, "Largest documented funding totals");
        row(fund, "Industry", "Funding", null, "line key");
        for (const f of m.founders) row(fund, f.label, f.value);
        para(
          fund,
          "Each founder represents one distinct company. Funding totals can include rounds raised after a founder left.",
          "note",
        );
      }
      if (m.aum) {
        const investors = section(p, "Investors in the sample");
        const { partners, directors } = m.investmentRoles;
        para(
          investors,
          "The sample includes " +
            [
              partners ? label(partners, "partner") : "",
              directors ? label(directors, "managing director") : "",
            ]
              .filter(Boolean)
              .join(" and ") +
            ". The combined figure counts each firm’s assets once. Personal wealth and individual fund sizes are excluded.",
        );
      }
      if (m.logos.length) {
        if (m.reviewed || rich) {
          const logos = section(
            p,
            m.reviewed ? "Teams with reviewed affiliations" : "Companies mentioned in bios",
          );
          para(
            logos,
            m.logos.map((t) => t.label + (m.reviewed ? "" : " (" + num(t.count) + ")")).join("   ·   "),
            "names",
          );
          if (!m.reviewed)
            para(
              logos,
              "These are mentions in bios without a protected flag. They do not establish employment.",
              "note",
            );
        } else {
          distribute(
            p,
            "Mentions by company",
            [...m.logos].sort((a, b) => b.count - a.count),
            N,
            "Company",
            true,
          );
          para(
            p,
            "Counts omit mentions in profiles flagged protected. Shares use all nonempty bios.",
            "note",
          );
        }
      }
      const dates = m.disclosureDates;
      const when = dates.length
        ? "Research dates in the supplied file range from " + dates[0] + " to " + dates.at(-1) + ". "
        : "";
      note(
        p,
        m.demo ? "Fictional illustration" : "Scope of the evidence",
        m.demo
          ? "All amounts and affiliations here are invented to demonstrate the layout. No real follower relationships are implied."
          : rich
            ? (dates.length === 1 ? "Research as of " + dates[0] + ". " : when) +
              "Figures come from the supplied research file and may reflect different reporting dates. Dollar amounts are rounded. A plus sign indicates a lower bound. Supporting links stay in the private research file."
            : "Each organization appears once. A follow does not imply endorsement. The team list is limited to the organizations tracked in this wrap.",
      );
    }
    pages.forEach((p, i) => {
      const footer = add(p, "footer");
      add(
        footer,
        "span",
        m.demo
          ? "Illustration only · All profiles and figures are fictional"
          : "X follower analysis · " + num(m.total) + " profiles",
      );
      add(
        footer,
        "span",
        String(i + 1).padStart(2, "0") + " / " + String(pages.length).padStart(2, "0"),
      );
    });
  }
  function checkLayout() {
    for (const page of document.querySelectorAll("#wrap-report .sheet")) {
      if (!page.offsetHeight) continue;
      const exceeds = () =>
        page.lastElementChild.getBoundingClientRect().bottom >
          page.getBoundingClientRect().bottom - 27 || page.scrollWidth > page.clientWidth + 1;
      if (exceeds()) page.classList.add("compact");
      if (exceeds()) page.classList.add("tight");
      if (exceeds()) throw Error("Report page too large. Shorten long detail labels and retry.");
    }
  }
  window.addEventListener("beforeprint", checkLayout);
  return { render, checkLayout };
})();
