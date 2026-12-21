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
const { questions } = require("../interview.js");
const { infographicDraft } = require("../render.js");
const { inspect } = require("../choice.js");
const { launch } = require("./browser.cjs");

// A coding agent may clone this repo mid-chat, before it has loaded the
// project instructions. Keep startup local and return control to that chat.
function start({ handle, focus }) {
  const hasHandle = /^@?[A-Za-z0-9_]{1,15}$/.test(handle?.trim() || "");
  const hasFocus = focus?.split(",").some((s) => s.trim());
  const question = "types of followers would you like to feature and learn more about?";
  const examples =
    "Pick up to three, like founders, engineers and investors, or writers and musicians. You can also say “surprise me.”";
  console.log("X Follower Wrap 2027 · Codex and Claude Code");
  console.log("Read AGENTS.md in this checkout and follow the full workflow in chat.");
  console.log(
    "Use this opener only for a new wrap, however the request is phrased. " +
      "Use answers already in chat. On follow-ups, continue from the current step and honor changes.",
  );
  if (!hasHandle || !hasFocus) {
    console.log("Ask only for missing answers in the user's language, then wait.\n");
    if (hasFocus) console.log("What’s your X handle?");
    else {
      const opening = hasHandle ? "Which" : "What’s your X handle, and which";
      console.log([opening, question, examples].join(" "));
    }
  }
  console.log(
    "\nOnce both answers are known, continue at step 2. Letting you choose the groups counts as an answer. " +
      "Respect the user's scope. By default, check free Apify credits before collection. " +
      "Compare follower groups, verify the surprises and get approval for the full infographic text " +
      "before creating the PDF, graphic and punchy tweet.",
  );
}

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: "string", multiple: true },
      handle: { type: "string" },
      highlights: { type: "string" },
      out: { type: "string" },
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
  // The coding agent interprets natural language in the original chat.
  // Never echo starter text or use it to select a collection or render mode.
  if (Object.keys(values).every((key) => key === "handle" || key === "focus")) return start(values);
  if (positionals.length)
    throw Error("Use starter text separately from data, demo and generation options.");
  values.out ??= "private/wrap";
  if (values.help) {
    console.log("Run npm start for the guided conversation in AGENTS.md.");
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
  if (!values.demo && !values.input)
    throw Error(
      "This operation needs --input FILE. For a personal wrap, run npm start and follow AGENTS.md.",
    );
  const demo = values.demo ? require("../examples/demo.js") : null;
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
  // Delegating the group choice starts discovery, just like omitting --focus.
  if (values.focus !== undefined && !/^surprise me[!.]?$/i.test(values.focus.trim()))
    highlights = { focus: require("../focus").simple(values.focus) };
  const data = analyze(input);
  const options = { demo: values.demo, handle: values.handle, highlights };
  let m = build(data, options);
  const preview = values.preview || (!values.demo && !values.final && !values.draft);
  if (preview || highlights?.focus || values.groups) {
    let choice = inspect(data, highlights?.focus, m);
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
      choice = inspect(data, choice.topFocus, m);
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
              g.definition +
              "\n    " +
              g.insight,
          );
      };
      show("Follower profile groups you chose", choice.selected);
      if (pending && choice.different)
        show(
          "Other follower profiles that ranked higher",
          choice.top.filter((g) => !choice.selected.includes(g)),
        );
      else if (!choice.selected.length) show("Largest follower profile groups found", choice.top);
      if (pending && choice.reason) console.log(choice.reason);
      console.log("Shares use nonempty bios. Groups can overlap. Matches reflect bio wording.");
      if (pending) {
        console.log("\n" + choice.question);
        console.log(
          choice.different
            ? "After the user chooses, repeat --preview with --groups selected or --groups top, or revise the profile list."
            : "After the user chooses, repeat --preview with --groups selected or revise the profile list.",
        );
        console.log("No files written.");
        if (!preview) process.exitCode = 2;
        return;
      }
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
      const prompts = questions(m, { ...choice, required: false, decided: Boolean(values.groups) });
      if (prompts.length) console.log("\nChoose what to investigate");
      prompts.forEach((q, i) => console.log(i + 1 + ". " + q));
      console.log(
        "No files written. Use --draft to review the full infographic text before --final.",
      );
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
    console.log("Full infographic text preview · no image has been generated");
    const sections = infographicDraft(m);
    for (const { label, rows } of sections) console.log("\n[" + label + "]\n" + rows.join("\n"));
    console.log("\nPrivate review notes · outside the infographic");
    const alternatives = [];
    const onImage = (s) => sections.some(({ rows }) => rows.some((row) => row.startsWith(s)));
    if (m.billionCompanies)
      alternatives.push(
        num(m.billionCompanies) +
          (m.billionCompanies === 1 ? " company raised" : " companies each raised") +
          " at least $1B.",
      );
    if (
      m.reviewed &&
      m.logos.length > 2 &&
      !onImage("Teams in my audience") &&
      !onImage("Ten tech teams")
    )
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
    if (m.aum && m.firms > 1 && !onImage(m.aum)) {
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
    if (m.fields.diverse && !onImage("Fields in my audience"))
      alternatives.push(
        "Field breakdown · " +
          m.fields.slices.map((t) => t.label + " " + percent(t.count, m.fields.total)).join(" · ") +
          " of " +
          num(m.fields.total) +
          " bios with a recognized role",
      );
    if (m.words.length && !onImage("Most common keywords"))
      alternatives.push(
        "Top terms · " +
          m.words
            .slice(0, 3)
            .map((w) => w.label + " " + percent(w.count, m.withBio))
            .join(" · "),
      );
    if (m.overlaps[0]?.count >= 5 && !onImage("Topics that appear together"))
      alternatives.push(
        "Shared topics · " +
          m.overlaps
            .slice(0, 2)
            .filter((p) => p.count >= 5)
            .map((p) => p.label + " (" + num(p.count) + ")")
            .join(" · "),
      );
    if (m.report.themes.length && m.focus && !onImage("Topics across all bios"))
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
    console.log(
      "\nWhat would you keep, cut or swap? Approve this infographic text before generating the image. No files written.",
    );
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
