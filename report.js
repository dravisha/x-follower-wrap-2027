// Build the same sheets from the aggregate model for browser print and offline PDF.
(function () {
  const { num, percent } = typeof module !== "undefined" ? require("./model") : WrapModel;

  if (typeof module !== "undefined") require("./assets/marks");
  const { logoArtwork, bioLogoCaption } =
    typeof module !== "undefined" ? require("./render") : globalThis;
  const Story = typeof module !== "undefined" ? require("./story") : globalThis.WrapStory;

  function add(parent, tag, text, className = "") {
    const el = { tag, text, className, children: [] };
    parent.children.push(el);
    return el;
  }
  const box = (p, cls) => add(p, "div", null, cls);
  const note = (p, text) => add(p, "p", text, "note");
  const qty = (n, unit, plural = unit + "s") => num(n) + " " + (n === 1 ? unit : plural);
  function section(p, title, caption) {
    const block = add(p, "section");
    const heading = box(block, "heading");
    add(heading, "h2", title);
    if (caption) note(heading, caption);
    return block;
  }

  function audience(p, m) {
    const matches = m.themes.filter((t) => t.count > 0);
    if (!matches.length) return;
    const grouped = !!m.focus;
    const overlaps = grouped ? m.focus.overlap : m.overlaps.length;
    const caption = "Share of nonempty bios" + (overlaps ? " · Categories overlap" : "");
    const block = section(p, grouped ? "Selected groups" : "Top themes", caption);
    const grid = box(block, "groups");
    for (const item of matches) {
      const group = box(grid, "group");
      add(group, "b", percent(item.count, m.withBio));
      add(group, "h3", item.label);
      const def = m.focus?.sections.find((g) => g.label === item.label)?.definition;
      note(group, qty(item.count, "bio") + (def ? " · e.g. " + def : ""));
    }
  }

  // Comparisons use each group's own complement. Reviewed counts are minimums,
  // never compared with profiles for which no source review took place.
  function findings(p, m, compact) {
    const items = (m.insights || []).slice(0, compact ? 1 : 3);
    if (!items.length) return;
    const block = section(
      p,
      m.themes.length === 1 ? "What sets this group apart" : "What sets these groups apart",
    );
    block.className = "band";
    const measured = items.filter((d) => !d.checked);
    if (measured.length) {
      const row = box(block, "compare key");
      for (const title of ["Group", "Topic", "In this group", "Other bios"])
        add(row, "span", title);
      const rate = (parent, n, total) => {
        const cell = box(parent, "rate");
        add(cell, "b", percent(n, total));
        add(cell, "span", num(n) + " of " + num(total));
      };
      for (const item of measured) {
        const line = box(block, "compare");
        add(line, "span", item.group);
        add(line, "span", item.label);
        rate(line, item.count, item.base);
        rate(line, item.outside, m.withBio - item.base);
      }
    }
    for (const item of items.filter((d) => d.checked)) {
      const line = box(block, "confirmed");
      add(line, "span", item.group + " · " + item.label);
      add(
        line,
        "span",
        "At least " + num(item.count) + " of " + num(item.base) + " confirmed by public sources",
      );
    }
  }

  function vocabulary(p, m, compact) {
    const topics = m.topics?.length >= 2 && !!(m.focus || m.milestones.length);
    const words = (topics ? m.topics : m.words).slice(0, compact ? 3 : 5);
    if (words.length) {
      const chart = section(p, topics ? "Other topics in follower bios" : "Most common keywords");
      chart.className = "chart";
      const header = box(chart, "chart-row key");
      for (const title of [topics ? "Topic" : "Word", "Bios", "Share"]) add(header, "span", title);
      for (const item of words) {
        const row = box(chart, "chart-row");
        add(row, "span", item.label);
        const bar = add(row, "progress");
        bar.max = words[0].count;
        bar.value = item.count;
        add(row, "span", num(item.count));
        add(row, "span", percent(item.count, m.withBio));
      }
    }
    if (m.focus || compact) return;
    const pairs = m.overlaps.filter((item) => item.count >= 2).slice(0, 3);
    if (!pairs.length) return;
    const block = section(p, "Themes that appear together");
    block.className = "band";
    for (const item of pairs) {
      const line = box(block, "confirmed");
      add(line, "span", item.label);
      add(line, "span", qty(item.count, "bio") + " · " + percent(item.count, m.withBio));
    }
  }

  function teamMark(parent, mark) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const [x, y, right, bottom] = mark.bounds;
    svg.setAttribute("viewBox", [x, y, right - x, bottom - y].join(" "));
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    const op = { moveTo: "M", lineTo: "L", curveTo: "C", close: "Z" };
    path.setAttribute("d", mark.commands.map(([k, ...v]) => op[k] + v.join(" ")).join(" "));
    path.setAttribute("fill-rule", mark.fillMode === 0 ? "evenodd" : "nonzero");
    svg.append(path);
    parent.append(svg);
  }

  function achievements(p, milestones) {
    if (!milestones.length) return;
    const block = section(
      p,
      "Standout followers",
      milestones.some((s) => s.employer)
        ? "Includes self-reported workplaces"
        : "Reviewed roles and achievements",
    );
    for (const { field, fact } of milestones) {
      const row = box(block, "credit");
      add(row, "b", field);
      add(row, "span", fact);
    }
  }

  function research(p, m) {
    const vc = m.capital || m.aum;
    const n = m.founders.length;
    const more = m.companyCount > n && m.raisedAll;
    if (n > 1) {
      const ranking = section(
        p,
        n === 5 ? "Top five founders among those checked" : "Companies founded by followers",
        "Funding by industry",
      );
      for (const [i, f] of m.founders.entries()) {
        const row = box(ranking, "funding");
        add(row, "span", String(i + 1).padStart(2, "0"));
        add(row, "span", f.label);
        add(row, "b", f.value);
      }
    }
    if (m.raised || vc) {
      const facts = box(p, "band totals");
      const amount = (value, text) => {
        const cell = box(facts, "amount");
        add(cell, "b", value);
        add(cell, "span", text);
      };
      if (m.raised)
        amount(
          m.raised,
          n === 1
            ? "One founder’s company · " + m.founders[0].label + " · funding raised"
            : more
              ? "Funding across the top five companies"
              : "Funding across " + qty(n, "company", "companies"),
        );
      if (vc)
        amount(
          vc,
          (m.capital ? "Reported VC capital" : "Assets under management") +
            " at " +
            qty(m.firms, "firm"),
        );
    }
    if (more)
      add(
        p,
        "p",
        "Across all " +
          num(m.companyCount) +
          " companies with verified funding, " +
          "the total was " +
          m.raisedAll +
          "." +
          (m.raisedTen && m.companyCount > 10
            ? " The top ten accounted for " + m.raisedTen + "."
            : ""),
        "roles",
      );
    if (vc) {
      const { partners, directors } = m.investmentRoles;
      const roles = [
        partners && qty(partners, "partner"),
        directors && qty(directors, "managing director"),
      ]
        .filter(Boolean)
        .join(" and ");
      add(
        p,
        "p",
        roles +
          " from " +
          (m.firms === 1 ? "this firm" : "these firms") +
          (partners + directors === 1 ? " follows me." : " follow me."),
        "roles",
      );
      if (m.capitalNote) note(p, m.capitalNote);
    }
    const caption = bioLogoCaption(m);
    if ((m.reviewed || caption) && m.logos.length) {
      const team = section(p, "Where my followers work", caption || "Reviewed affiliations");
      const grid = box(team, "marks");
      const rows = m.logos.length > 5 ? 2 : 1;
      grid.columns = Math.max(3, Math.ceil(m.logos.length / rows));
      for (const item of m.logos) {
        const cell = box(grid, "brand");
        Object.assign(cell, logoArtwork(item));
        add(cell, "span", item.label);
      }
    }
    if (m.raised || vc) {
      const dates = m.disclosureDates;
      const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
      const when = dates.length
        ? "Research as of " + date.format(new Date(dates.at(-1))) + ". "
        : "";
      const scope = m.raised ? "Funding can include rounds after a founder left. " : "";
      const caveat =
        vc?.endsWith("+") || m.raised?.endsWith("+") || m.raisedAll?.endsWith("+")
          ? "A plus sign marks a lower bound."
          : "Amounts are rounded.";
      note(p, when + scope + "Reporting dates can differ. " + caveat);
    }
  }

  function sheets(m) {
    const pages = [];
    const page = (title) => {
      const p = add({ children: pages }, "article", null, "sheet");
      const header = add(p, "header");
      add(header, "span", (m.handle ? "@" + m.handle + "   /   " : "") + "X Follower Wrap");
      add(header, "span", m.demo ? "Fictional demo" : m.date);
      add(p, "h1", title);
      return p;
    };
    const plan = Story.plan(m);
    const milestones = Story.stories(m).filter((r) => !r.standalone);
    const works = m.works || [];
    const reviewed = !!(milestones.length || works.length);
    const bioLogos = !!bioLogoCaption(m);
    const teams = m.reviewed || bioLogos ? m.logos.length : 0;
    const vc = m.capital || m.aum;
    const sections = Number(!!m.raised) + Number(!!vc) + Number(!!teams);
    const substantial =
      m.founders.length >= 3 ||
      (works.length && sections) ||
      (sections >= 2 &&
        (m.founders.length + teams >= 4 || sections === 3 || milestones.length >= 2));
    const hasMatches = m.themes.some((item) => item.count > 0);
    const shortWorkplaceStory =
      plan.lead?.employer && milestones.length === 1 && !works.length && !vc;
    const separate =
      substantial && !shortWorkplaceStory && !!(hasMatches || m.words.length || milestones.length);
    const compact = !separate && (m.raised || vc);
    const leadFact = !plan.collection && plan.lead && !plan.lead.standalone ? plan.lead.fact : null;
    const p = page(leadFact || (plan.collection ? plan.headline : "Who follows me on X?"));
    const lead =
      m.withBio === m.total
        ? qty(m.withBio, "follower bio") + " analyzed"
        : qty(m.total, "profile") + " analyzed   ·   " + qty(m.withBio, "nonempty bio");
    add(p, "p", lead, "lead");
    audience(p, m);
    achievements(
      p,
      milestones.filter((t) => t.fact !== leadFact && !t.work),
    );
    if (works.length) {
      const examples = [plan.lead, ...plan.rest]
        .filter((s) => s?.work)
        .slice(0, 5)
        .map((s) => s.work);
      const title = { film: "Screen credits", song: "Chart positions", paper: "Selected papers" };
      const block = section(
        p,
        examples.every((w) => w.kind === examples[0].kind)
          ? title[examples[0].kind]
          : "Selected credits",
        examples.length < works.length
          ? "Showing " + examples.length + " of " + works.length + " works"
          : "",
      );
      for (const w of examples) {
        const row = box(block, "credit");
        add(row, "b", w.group);
        add(
          row,
          "span",
          [
            w.title,
            Story.source(w),
            !Story.mentionsMetric(w) && Story.measurement(w),
            w.relatedFact !== leadFact && w.relatedFact,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
    }
    // A short page beats a repeated ranking or a second chart of job titles.
    if (!reviewed || (!compact && !works.length && m.topics?.length >= 2))
      vocabulary(p, m, compact || reviewed);
    if (!reviewed || (!works.length && !compact))
      findings(p, m, compact || (milestones.length > 0 && !separate && teams));
    if (!reviewed && !sections && !hasMatches && !m.words.length && !m.insights?.length) {
      const sparse = section(p, "No recurring keywords yet");
      add(
        sparse,
        "p",
        "The English keyword search found no repeated words or standard themes. " +
          "Try selecting a role in the language your followers use.",
      );
    }

    if (sections) {
      const details = separate
        ? page(vc ? "Companies and capital" : "Companies in my audience")
        : p;
      if (separate) details.className += " research";
      research(details, m);
    }
    const workplaceNote =
      bioLogos && m.hasReviewedRoles
        ? "Workplaces come from public bios and reviewed roles. A follow implies no endorsement."
        : "Workplaces are self-reported in public bios. A follow implies no endorsement.";
    pages.forEach((sheet, i) => {
      const f = add(sheet, "footer");
      const caveat = m.demo
        ? "Fictional example. All profiles and research figures are invented."
        : i === 0
          ? m.employer || (bioLogos && !separate)
            ? workplaceNote
            : reviewed
              ? "Roles in bios can change. The achievements above were checked against public sources."
              : "Bio matches can reflect interests or past roles. Each word counts once per bio."
          : m.raised && vc
            ? "Company funding and VC capital are separate totals. Each organization counts once per total."
            : bioLogos
              ? workplaceNote
              : "The figures cover only organizations with reviewed sources.";
      add(f, "span", caveat);
      add(
        f,
        "span",
        String(i + 1).padStart(2, "0") + " / " + String(pages.length).padStart(2, "0"),
      );
    });
    return pages;
  }

  function render(m) {
    function element(node) {
      const el = document.createElement(node.tag);
      if (node.className) el.className = node.className;
      if (node.text != null) el.textContent = node.text;
      if (node.columns) el.style.setProperty("--columns", node.columns);
      if (node.mark) teamMark(el, node.mark);
      if (node.png) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = node.png;
        el.append(img);
      }
      if (node.tag === "progress") {
        el.max = node.max;
        el.value = node.value;
        el.setAttribute("aria-hidden", "true");
      }
      el.append(...node.children.map(element));
      return el;
    }
    document.getElementById("wrap-report").replaceChildren(...sheets(m).map(element));
  }

  function checkLayout() {
    for (const page of document.querySelectorAll("#wrap-report .sheet")) {
      if (!page.offsetHeight) continue;
      const exceeds = () =>
        page.lastElementChild.getBoundingClientRect().bottom >
          page.getBoundingClientRect().bottom - 26 || page.scrollWidth > page.clientWidth + 1;
      page.classList.remove("roomy", "compact", "tight");
      const footer = page.lastElementChild;
      const space =
        footer.getBoundingClientRect().top -
        footer.previousElementSibling.getBoundingClientRect().bottom;
      if (space > 195) page.classList.add("roomy");
      if (exceeds()) page.classList.remove("roomy");
      if (exceeds()) page.classList.add("compact");
      if (exceeds()) page.classList.add("tight");
      if (exceeds()) throw Error("Report page too large. Shorten long detail labels and retry.");
    }
  }
  if (typeof module !== "undefined") module.exports = { sheets };
  else {
    window.addEventListener("beforeprint", checkLayout);
    globalThis.WrapReport = { render, checkLayout };
  }
})();
