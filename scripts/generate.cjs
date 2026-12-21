#!/usr/bin/env node
// No network connections or X credentials needed. The browser gets only a summary.
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const { analyze } = require("../analysis.js");
const {
  build,
  caption,
  fullPost,
  num,
  percent,
  customize,
  researchGaps,
  qualityAdvice,
} = require("../model.js");
const demo = require("../examples/demo.js");

const { questions } = require("../interview.js");
const { inspect } = require("../choice.js");
const { launch } = require("./browser.cjs");

async function run() {
  const { values } = parseArgs({
    options: {
      input: { type: "string", multiple: true },
      handle: { type: "string" },
      highlights: { type: "string" },
      out: { type: "string", default: "private/wrap" },
      groups: { type: "string" },
      focus: { type: "string" },
      draft: { type: "boolean" },
      omit: { type: "string" },
      preview: { type: "boolean" },
      final: { type: "boolean" },
      spotlight: { type: "string" },
      chart: { type: "string" },
      bottom: { type: "string" },
      "word-shares": { type: "boolean" },
      demo: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "node scripts/generate.cjs --input FILE [--input FILE] [--handle USER] [--focus GROUPS | --highlights FILE] [--preview | --draft | --final] [--groups selected|top] [--spotlight N] [--omit N,N] [--chart themes|pairs] [--bottom words|comparisons|milestones|teams|fields] [--word-shares] [--out NEW_FOLDER]\nUse --demo alone for fictional data.",
    );
    return;
  }
  if ([values.preview, values.draft, values.final].filter(Boolean).length > 1)
    throw Error("Choose --preview, --draft or --final.");
  if (values.focus !== undefined && values.highlights)
    throw Error("Use --focus or --highlights, not both.");
  if (values.groups !== undefined && !["selected", "top"].includes(values.groups))
    throw Error("Choose --groups selected or --groups top.");
  if (
    values.demo &&
    (values.input ||
      values.highlights ||
      values.focus !== undefined ||
      values.handle ||
      values.groups)
  )
    throw Error("Use --demo separately from real inputs.");
  if (!values.demo && !values.input) throw Error("Choose --input FILE or --demo.");
  const folder = path.resolve(values.out);
  const input = values.demo ? [demo.data] : values.input.map((f) => fs.readFileSync(f, "utf8"));
  let highlights;
  if (values.demo) highlights = demo.highlights;
  else if (values.highlights) {
    try {
      highlights = JSON.parse(fs.readFileSync(values.highlights, "utf8").replace(/^\uFEFF/, ""));
    } catch {
      throw Error("Cannot read highlights. Check the path and JSON syntax.");
    }
  }
  if (values.focus !== undefined) highlights = { focus: require("../focus").simple(values.focus) };
  const data = analyze(input);
  const options = { demo: values.demo, handle: values.handle, highlights };
  let m = build(data, options);
  const preview = values.preview || (!values.demo && !values.final && !values.draft);
  if (preview || highlights?.focus || values.groups) {
    let choice = inspect(data, highlights?.focus);
    if (values.groups === "selected" && !choice.selected.length)
      throw Error("Supply a focus list in --highlights to keep the selected groups.");
    if (values.groups === "top" && (!choice.selected.length || choice.different)) {
      if (!choice.topFocus.length)
        throw Error("No matching roles. Choose specific groups in --highlights.");
      if (m.raised || m.aum || m.reviewed || m.milestones.length)
        console.warn(
          "Switched groups. Separate achievement, financial and team research is omitted. Review it against the new lineup before adding it back.",
        );
      m = build(data, { ...options, highlights: { focus: choice.topFocus } });
      choice = inspect(data, choice.topFocus);
    }
    const pending = choice.required && !values.groups;
    if (preview || pending) {
      console.log(
        num(m.total) +
          " profiles · " +
          num(m.withBio) +
          " nonempty bios · " +
          num(m.duplicates) +
          " duplicates · " +
          num(m.skipped) +
          " skipped",
      );
      const show = (name, entries) => {
        if (!entries.length) return;
        console.log(name);
        for (const g of entries)
          console.log(
            "  " +
              g.label +
              "  " +
              percent(g.count, m.withBio) +
              "  (" +
              num(g.count) +
              ")  " +
              g.definition,
          );
      };
      show("Your groups", choice.selected);
      if (choice.different || !choice.selected.length) show("Largest groups checked", choice.top);
      if (choice.reason) console.log(choice.reason);
      console.log("Shares use nonempty bios. Groups can overlap. Matches reflect bio wording.");
      console.log("Across the audience");
      for (const item of m.report.themes.slice(0, 3))
        console.log("  " + item.label + "  " + percent(item.count, m.withBio));
      if (m.words.length)
        console.log(
          "  Keywords  " +
            m.words
              .slice(0, 3)
              .map((w) => w.label + " (" + num(w.count) + ")")
              .join(" · "),
        );
      if (m.fields.diverse)
        console.log(
          "  Mixed audience · a field chart can cover " +
            num(m.fields.total) +
            " bios with a recognized role.",
        );
      if (m.insights.length) {
        console.log("Possible highlights");
        m.insights
          .slice(0, 5)
          .forEach((d, i) =>
            console.log(
              "  " +
                (i + 1) +
                ". " +
                d.group +
                " · " +
                d.label +
                (d.checked
                  ? " · " + num(d.count) + " verified"
                  : "  " +
                    percent(d.count, d.base) +
                    " vs " +
                    percent(d.outside, m.withBio - d.base) +
                    " in other bios"),
            ),
          );
      }
      const prompts = questions(m, values.groups ? { ...choice, required: false } : choice);
      if (prompts.length) console.log("\nBefore rendering");
      prompts.forEach((q, i) => console.log(i + 1 + ". " + q));
      if (pending)
        console.log(
          "Pass --groups selected or --groups top after the user chooses, or revise the focus file.",
        );
      console.log("No files written. Use --final after reviewing the findings.");
      if (!preview && pending) process.exitCode = 2;
      return;
    }
  }
  customize(m, {
    spotlight: values.spotlight,
    omit: values.omit,
    chart: values.chart,
    bottom: values.bottom,
    wordShare: values["word-shares"],
  });
  if (values.draft) {
    console.log("Draft · " + num(m.total) + " profiles with " + num(m.withBio) + " nonempty bios");
    console.log(caption(m));
    console.log("\nGraphic");
    console.log(m.themes.map((t) => t.label + " " + percent(t.count, m.withBio)).join(" · "));
    if (m.raisedTen) console.log("Top ten companies · " + m.raisedTen + " in verified funding");
    if (m.raised) console.log(m.founders.map((f) => f.label + " " + f.value).join(" · "));
    for (const item of m.milestones) console.log(item.field + " · " + item.fact);
    if (m.reviewed) console.log("Reviewed teams · " + m.logos.map((t) => t.label).join(", "));
    const remaining = m.insights.slice(0, 4);
    for (const d of remaining)
      console.log(
        d.group +
          " · " +
          d.label +
          " · " +
          (d.checked
            ? num(d.count) + " verified"
            : percent(d.count, d.base) +
              " vs " +
              percent(d.outside, m.withBio - d.base) +
              " of other bios"),
      );
    const alternatives = [];
    if (m.billionCompanies)
      alternatives.push(
        num(m.billionCompanies) +
          (m.billionCompanies === 1 ? " company raised" : " companies each raised") +
          " at least $1B.",
      );
    if (m.reviewed && m.logos.length > 2)
      alternatives.push(
        "Team spotlight · " +
          m.logos
            .slice(0, 3)
            .map((t) => t.label)
            .join(" · ") +
          " among " +
          m.logos.length +
          " reviewed teams.",
      );
    if (m.aum && m.firms > 1) {
      const { partners, directors } = m.investmentRoles;
      alternatives.push(
        "VC roles · " +
          [
            partners && num(partners) + (partners === 1 ? " partner" : " partners"),
            directors &&
              num(directors) + (directors === 1 ? " managing director" : " managing directors"),
          ]
            .filter(Boolean)
            .join(" and ") +
          " across " +
          num(m.firms) +
          " firms.",
      );
    }
    if (m.fields.diverse)
      alternatives.push(
        "Field breakdown · " +
          m.fields.slices.map((t) => t.label + " " + percent(t.count, m.fields.total)).join(" · ") +
          " of " +
          num(m.fields.total) +
          " bios with a recognized role",
      );
    if (m.words.length)
      alternatives.push(
        "Top terms · " +
          m.words
            .slice(0, 3)
            .map((w) => w.label + " " + percent(w.count, m.withBio))
            .join(" · "),
      );
    if (m.overlaps[0]?.count >= 5)
      alternatives.push(
        "Shared topics · " +
          m.overlaps
            .slice(0, 2)
            .filter((p) => p.count >= 5)
            .map((p) => p.label + " (" + num(p.count) + ")")
            .join(" · "),
      );
    if (m.report.themes.length && m.focus)
      alternatives.push(
        "Broader themes · " +
          m.report.themes
            .slice(0, 2)
            .map((t) => t.label + " " + percent(t.count, m.withBio))
            .join(" · "),
      );
    if (alternatives.length)
      console.log("\nOther angles to consider\n" + alternatives.slice(0, 3).join("\n"));
    console.log("\nPrivate review · " + qualityAdvice(m));
    console.log("\nWhat would you keep, cut or swap? No files written.");
    return;
  }
  if (researchGaps(m)) console.warn(researchGaps(m));
  if (fs.existsSync(folder))
    throw Error("Choose a new --out directory to preserve previous files.");
  const browser = await launch();
  let img, pdf;
  try {
    const page = await browser.newPage();
    await page.route(/^https?:/, (route) => route.abort());
    const home = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
    await page.goto(home);
    img = await page.evaluate(async (model) => {
      const canvas = document.createElement("canvas");
      await paintWrap(canvas, model);
      return canvas.toDataURL("image/png").split(",")[1];
    }, m);
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async (model) => {
      document.title = model.demo ? "X Follower Wrap | Fictional demo" : "X Follower Wrap";
      WrapReport.render(model);
      await document.fonts.ready;
      WrapReport.checkLayout();
    }, m);
    pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  } finally {
    await browser.close();
  }
  fs.mkdirSync(path.dirname(folder), { recursive: true, mode: 0o700 });
  fs.mkdirSync(folder, { mode: 0o700 });
  const write = (name, v) =>
    fs.writeFileSync(path.join(folder, name), v, { mode: 0o600, flag: "wx" });
  write("wrap.png", Buffer.from(img, "base64"));
  write("report.pdf", pdf);
  write("post.txt", caption(m) + "\n");
  write("post-long.txt", fullPost(m) + "\n");
  write("summary.json", JSON.stringify(m, null, 2) + "\n");
  console.log(
    "Wrote report.pdf, wrap.png, post.txt, post-long.txt and summary.json to",
    values.out,
  );
  console.log(
    m.total,
    "followers analyzed,",
    m.withBio,
    "with bios,",
    m.duplicates,
    "duplicates,",
    m.skipped,
    "skipped.",
  );
  if (m.skipped) console.warn("Review the source export for partial results.");
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
