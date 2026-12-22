#!/usr/bin/env node
// No X credentials needed. Optional logo requests use public company domains only.
const path = require("node:path");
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
  profileHandle,
  delegatedFocus,
} = require("../model.js");
const { questions } = require("../interview.js");
const { infographicDraft } = require("../render.js");
const { inspect } = require("../choice.js");
const { editorialNotes } = require("./editorial.cjs");
const { plan } = require("../story");
const { comparison, imageText, reviewFile } = require("./review.cjs");

// A coding agent may clone this repo mid-chat, before it has loaded the
// project instructions. Keep startup local and return control to that chat.
function start({ handle, focus, delegate }) {
  const hasHandle = Boolean(profileHandle(handle));
  const hasFocus = delegate || focus?.split(",").some((s) => s.trim());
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
      "Explain up front that the default route needs Apify Free and that timing depends on export size and research depth. " +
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
      delegate: { type: "boolean" },
      focus: { type: "string" },
      draft: { type: "boolean" },
      omit: { type: "string" },
      preview: { type: "boolean" },
      editorial: { type: "boolean" },
      final: { type: "boolean" },
      spotlight: { type: "string" },
      lead: { type: "string" },
      chart: { type: "string" },
      bottom: { type: "string" },
      "word-shares": { type: "boolean" },
      demo: { type: "boolean" },
      fictional: { type: "boolean" },
      "review-file": { type: "string" },
      renderer: { type: "string" },
      logos: { type: "string" },
      help: { type: "boolean" },
    },
  });
  // The coding agent interprets natural language in the original chat.
  // Never echo starter text or use it to select a collection or render mode.
  if (Object.keys(values).every((key) => ["handle", "focus", "delegate"].includes(key)))
    return start(values);
  if (positionals.length)
    throw Error("Use starter text separately from data, demo and generation options.");
  values.out ??= "private/wrap";
  if (values.help) {
    console.log("Run npm start for the guided conversation in AGENTS.md.");
    console.log(
      "node scripts/generate.cjs --input FILE [--input FILE] [--handle USER] [--focus GROUPS | --highlights FILE] [--preview | --editorial | --draft | --final] [--groups selected|top] [--delegate] [--lead GROUP] [--spotlight N] [--omit N,N] [--chart themes|pairs] [--bottom words|comparisons|milestones|teams|fields|topics] [--word-shares] [--review-file FILE.txt] [--logos auto|offline|reviewed|off] [--renderer auto|browser|local] [--fictional] [--out NEW_FOLDER]\nUse --demo alone for fictional data.",
    );
    return;
  }
  if ([values.preview, values.draft, values.final, values.editorial].filter(Boolean).length > 1)
    throw Error("Choose one of --preview, --editorial, --draft or --final.");
  if (values.renderer !== undefined && !["auto", "browser", "local"].includes(values.renderer))
    throw Error("Choose --renderer auto, browser or local.");
  if (values["review-file"] !== undefined && !values["review-file"].endsWith(".txt"))
    throw Error("Use a .txt path for --review-file.");
  if (values.logos !== undefined && !["auto", "offline", "reviewed", "off"].includes(values.logos))
    throw Error("Choose --logos auto, offline, reviewed or off.");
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
  const delegated =
    values.delegate ||
    (delegatedFocus(values.focus) && !/^surprise me[.!]?$/i.test(values.focus.trim()));
  if (values.focus !== undefined && !delegatedFocus(values.focus))
    highlights = { focus: require("../focus").simple(values.focus) };
  const data = analyze(input);
  const options = {
    demo: Boolean(values.demo || values.fictional),
    handle: values.handle,
    highlights,
  };
  let m = build(data, options);
  const preview =
    values.preview || (!values.demo && !values.final && !values.draft && !values.editorial);
  if (preview || highlights?.focus || values.groups || delegated) {
    let choice = inspect(data, highlights?.focus, m);
    // When the user delegates editorial choices, keep any explicit lineup.
    // Never let delegation enable collection or bypass the image text review.
    const autoChosen =
      delegated && !values.groups && !choice.selected.length && choice.topFocus.length > 0;
    if (autoChosen) {
      m = build(data, { ...options, highlights: { ...highlights, focus: choice.topFocus } });
      choice = inspect(data, choice.topFocus, m);
    }
    if (delegated && !values.groups && choice.selected.length) values.groups = "selected";
    if (values.groups === "selected" && !choice.selected.length)
      throw Error("Supply a focus list in --highlights to keep the selected groups.");
    if (values.groups === "top" && (!choice.selected.length || choice.different)) {
      if (!choice.topFocus.length)
        throw Error("No matching roles. Choose specific groups in --highlights.");
      if (m.raised || m.aum || m.reviewed || m.milestones.length || m.works.length || m.employer)
        console.warn(
          "Switched groups. Separate achievement, financial and team research is omitted. Review it against the new lineup before adding it back.",
        );
      highlights = { focus: choice.topFocus, workplaces: highlights?.workplaces };
      m = build(data, { ...options, highlights });
      choice = inspect(data, choice.topFocus, m);
    }
    const pending = choice.required && !values.groups;
    if (preview || pending) {
      const leads = require("../employers").discover(
        data.profiles,
        highlights?.employer && m.employer ? [highlights.employer] : [],
      );
      const text = comparison(m, choice, pending, leads, autoChosen);
      if (delegated)
        console.log(
          "Editorial choices delegated. Use the strongest supported findings, keep names private and show the full infographic text for approval.",
        );
      const file = preview && values["review-file"];
      if (file) {
        reviewFile(file, text);
        console.log(
          "Paste this entire comparison in chat in one fenced block. Preserve every finding and percentage. Saved to",
          file,
        );
      }
      if (file && pending) {
        console.log(
          "WAIT for a reply. The initial focus is not a decision on these new results. End this turn with the question below.",
        );
        console.log(text);
        return;
      }
      const prompts =
        pending || delegated
          ? []
          : questions(m, { ...choice, required: false, decided: Boolean(values.groups) });
      if (file) {
        console.log("\n```text\n" + text + "```");
        if (prompts.length) {
          console.log("\nChoose what to investigate · skip anything already answered");
          prompts.forEach((q, i) => console.log(i + 1 + ". " + q));
        }
        return;
      }
      console.log(text);
      const groups = new Set([
        ...choice.selected,
        ...(pending || !choice.selected.length ? choice.top : []),
      ]);
      if (groups.size)
        console.log(
          "Matching terms · " +
            [...groups].map((g) => g.label + " (" + g.definition + ")").join(" · "),
        );
      if (pending) {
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
      if (prompts.length) console.log("\nChoose what to investigate");
      prompts.forEach((q, i) => console.log(i + 1 + ". " + q));
      console.log(
        "No files written. Use --draft to review the full infographic text before --final.",
      );
      return;
    }
  }
  // Discovery and the built-in demo never access the network. Resolve
  // before laying out the draft so approval covers the final company names.
  if (!values.demo) {
    await require("./workplace-logos.cjs").resolveLogos(m, data.profiles, highlights || {}, {
      mode: values.logos || "auto",
      offline: !!(values.fictional || values.logos === "offline"),
    });
  }
  customize(m, {
    spotlight: values.spotlight,
    lead: values.lead,
    omit: values.omit,
    chart: values.chart,
    bottom: values.bottom,
    wordShare: values["word-shares"],
  });
  if (values.editorial) {
    console.log(editorialNotes(m));
    return;
  }
  if (values.draft) {
    console.log("Full infographic text preview · no image has been generated");
    const sections = infographicDraft(m);
    const copy = imageText(sections);
    const file = values["review-file"];
    reviewFile(file, copy);
    console.log("\n" + copy);
    console.log("Private review notes · outside the infographic");
    if (file)
      console.log(
        "Paste the whole block above in chat, including all chart rows and the footnote. Link this copy and keep the same --review-file with --final after approval:",
        file,
      );
    console.log(editorialNotes(m));
    const alternatives = [];
    const storyline = plan(m);
    if (!storyline.collection && !m.chosenFinding && m.bottom !== "comparisons") {
      for (const item of storyline.rest.filter((r) => r.group).slice(0, 2)) {
        if (!storyline.ordered.some((r) => r.group === item.group && r !== item)) {
          alternatives.push("Lead with " + item.group + " · " + item.fact);
        }
      }
    }
    const onImage = (s) => sections.some(({ rows }) => rows.some((row) => row.includes(s)));
    if (m.raisedTen && !onImage(m.raisedTen))
      alternatives.push(
        "The ten highest-funded companies checked raised " + m.raisedTen + " combined.",
      );
    if (m.billionCompanies)
      alternatives.push(
        num(m.billionCompanies) +
          (m.billionCompanies === 1 ? " company raised" : " companies each raised") +
          " at least $1B.",
      );
    if (
      (m.reviewed || m.logoBasis === "bios") &&
      m.logos.length > 2 &&
      !sections.some((section) => section.label === "Team logos") &&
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
          (m.reviewed ? " reviewed teams." : " workplaces."),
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
    if (
      m.topics.length >= 2 &&
      !onImage("Other interests in their bios") &&
      !onImage("Other topics in their bios")
    )
      alternatives.push(
        "Other topics · " +
          m.topics
            .slice(0, 3)
            .map((t) => t.label + " " + percent(t.count, m.withBio))
            .join(" · "),
      );
    if (!storyline.headline && m.words.length && !onImage("Most common keywords"))
      alternatives.push(
        "Top terms · " +
          m.words
            .slice(0, 3)
            .map((w) => w.label + " " + percent(w.count, m.withBio))
            .join(" · "),
      );
    if (!storyline.headline && m.overlaps[0]?.count >= 5 && !onImage("Topics that appear together"))
      alternatives.push(
        "Shared topics · " +
          m.overlaps
            .slice(0, 2)
            .filter((p) => p.count >= 5)
            .map((p) => p.label + " (" + num(p.count) + ")")
            .join(" · "),
      );
    if (
      !storyline.headline &&
      m.report.themes.length &&
      m.focus &&
      !onImage("Topics across all bios")
    )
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
      "\nWhat would you keep, cut or swap? Approve this infographic text before generating the image." +
        (file ? "" : " No files written."),
    );
    return;
  }
  if (researchGaps(m)) console.warn(researchGaps(m));
  if (fs.existsSync(folder))
    throw Error("Choose a new --out directory to preserve previous files.");
  // The standard guided path also protects the reviewed draft if an agent
  // accidentally drops the flag on the final turn. Custom drafts take priority.
  const standard = path.resolve("private/infographic.txt");
  const review =
    values["review-file"] ??
    (!values.demo && path.dirname(folder) === path.dirname(standard) && fs.existsSync(standard)
      ? standard
      : undefined);
  if (review) reviewFile(review, imageText(infographicDraft(m)), true);
  const { img, pdf } = await require("./export.cjs").render(m, values.renderer);
  fs.mkdirSync(path.dirname(folder), { recursive: true, mode: 0o700 });
  fs.mkdirSync(folder, { mode: 0o700 });
  const write = (name, v) =>
    fs.writeFileSync(path.join(folder, name), v, { mode: 0o600, flag: "wx" });
  write("wrap.png", img);
  write("report.pdf", pdf);
  write("post.txt", caption(m) + "\n");
  write("post-long.txt", fullPost(m) + "\n");
  write("summary.json", JSON.stringify(m, (k, v) => (k === "png" ? undefined : v), 2) + "\n");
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
  console.log(
    "If quoting the tweet, use this complete saved text, including any fictional label.\n\n" +
      caption(m),
  );
  if (m.skipped) console.warn("Review the source export for partial results.");
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
