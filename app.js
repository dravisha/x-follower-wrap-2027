(function () {
  "use strict";
  const el = (id) => document.getElementById(id);
  let ready = null;
  let version = 0;
  function hideChoices() {
    el("choose").hidden = true;
    el("poster").hidden = false;
    el("lineups").replaceChildren();
    el("decisions").replaceChildren();
    el("decisions").hidden = true;
    el("decisions").onchange = null;
  }
  function ask(choice, model) {
    el("poster").hidden = true;
    el("choose").hidden = false;
    el("question").textContent = "Which groups should I feature?";
    el("reason").textContent = choice.reason;
    el("bases").textContent =
      "Share of " +
      WrapModel.num(model.withBio) +
      " nonempty bios. Groups can overlap. Match terms are examples.";
    el("review-note").hidden = !(
      choice.different &&
      (model.reviewed || model.aum || model.raised || model.milestones.length)
    );
    el("notice").textContent = "Choose the groups to feature before saving your wrap.";
    const option = (id, heading, groups, action) => {
      const box = document.createElement("section");
      const title = document.createElement("h3");
      title.textContent = heading;
      box.append(title);
      for (const g of groups) {
        const row = document.createElement("div");
        const pct = document.createElement("strong");
        pct.textContent = WrapModel.percent(g.count, model.withBio);
        const hint = document.createElement("small");
        hint.textContent = g.definition;
        row.append(g.label, pct, hint);
        box.append(row);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.id = id;
      button.textContent = action;
      button.onclick = () => show(false, id);
      box.append(button);
      el("lineups").append(box);
    };
    option(
      "selected",
      choice.narrowedStudents ? "Your groups with a narrower definition" : "Your groups",
      choice.selected,
      choice.narrowedStudents ? "Use these groups" : "Keep my groups",
    );
    if (choice.different)
      option("top", "Largest groups checked", choice.top, "Use the largest groups");
    el("question").focus();
  }
  // Keep this step text-only. Render the chart and report only on approval.
  function review(model, decision) {
    el("poster").hidden = true;
    el("choose").hidden = false;
    el("question").textContent = "What would you keep, cut or swap?";
    el("reason").textContent = model.themes
      .map((g) => g.label + " " + WrapModel.percent(g.count, model.withBio))
      .join("  ·  ");
    el("bases").textContent =
      "Shares use " + WrapModel.num(model.withBio) + " nonempty bios. Groups can overlap.";
    el("notice").textContent = "Review the findings, then generate your wrap.";
    el("review-note").hidden = true;
    const box = el("decisions");
    box.hidden = false;
    const elText = (tag, text, parent = box) => {
      const item = document.createElement(tag);
      item.textContent = text;
      parent.append(item);
      return item;
    };
    const draft = elText("p", "");
    draft.className = "copy";
    function select(label, answers) {
      const id = "pick-" + box.children.length;
      const title = elText("label", label);
      title.htmlFor = id;
      const picker = elText("select", "");
      picker.id = id;
      for (const [v, t] of answers) elText("option", t, picker).value = v;
      return picker;
    }
    const choices = model.insights.slice(0, 5);
    const switches = [];
    if (choices.length) {
      elText("h3", "Which findings should stay?");
      choices.forEach((d, i) => {
        const label = elText(
          "label",
          d.group +
            " · " +
            d.label +
            "   " +
            (d.checked
              ? WrapModel.num(d.count) + " verified"
              : WrapModel.percent(d.count, d.base) +
                " vs " +
                WrapModel.percent(d.outside, model.withBio - d.base) +
                " in other bios"),
        );
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = String(i + 1);
        input.checked = true;
        label.prepend(input);
        switches.push(input);
      });
    }
    const lead =
      choices.length > 1
        ? select("Which finding goes first?", [
            ["", "First kept finding"],
            ...choices.map((d, i) => [String(i + 1), d.group + " · " + d.label]),
          ])
        : null;
    const hasPairs = model.overlaps[0]?.count >= 2;
    const chart =
      !model.milestones.length &&
      !model.raised &&
      model.focus &&
      hasPairs &&
      model.report.themes.length
        ? select("What else should the chart show?", [
            ["pairs", "Shared topics like " + model.overlaps[0].label],
            ["themes", "Broad themes like " + model.report.themes[0].label],
          ])
        : null;
    const formats = [];
    if (model.reviewed) formats.push(["teams", "Reviewed teams · " + model.logos.length]);
    if (model.milestones.length && (model.raised || model.aum || model.reviewed))
      formats.push(["milestones", model.milestones.map((x) => x.field).join(" · ")]);
    if (model.fields.diverse)
      formats.push(["fields", "Field breakdown · " + WrapModel.num(model.fields.total) + " bios"]);
    const minComparisons = model.raised && (model.aum || model.capital) ? 1 : 2;
    if (model.insights.length >= minComparisons) formats.push(["comparisons", "Group comparisons"]);
    if (!model.milestones.length && model.focus?.sections.some((s) => s.words.length))
      formats.push(["words", "Other words by group"]);
    const bottom =
      formats.length > 1 ? select("Which section should close the graphic?", formats) : null;
    const shares =
      !model.milestones.length && model.words.length
        ? select("How should I show the top terms?", [
            [
              "counts",
              model.words[0].label + " · " + WrapModel.num(model.words[0].count) + " bios",
            ],
            [
              "shares",
              model.words[0].label + " · " + WrapModel.percent(model.words[0].count, model.withBio),
            ],
          ])
        : null;
    if (model.milestones.length)
      for (const row of model.milestones) elText("small", row.field + " · " + row.fact);
    if (model.reviewed) elText("small", model.logos.map((t) => t.label).join(" · "));
    const quality = elText("details", "");
    elText("summary", "Want a stronger draft?", quality);
    elText("p", WrapModel.qualityAdvice(model), quality);
    const ask = WrapInterview.questions(model, {
      selected: model.focus?.sections || [],
      top: [],
      required: false,
    });
    if (ask.length) {
      const guide = elText("details", "");
      elText("summary", "Research ideas for Codex or Claude Code", guide);
      for (const q of ask) elText("p", q, guide);
      elText(
        "small",
        "The offline preview uses your file. To include verified achievements, add reviewed highlights and review again.",
        guide,
      );
    }
    const button = elText("button", "Generate my wrap →");
    button.id = "approve";
    button.type = "button";
    function picks() {
      const removed = switches.filter((c) => !c.checked).map((c) => c.value);
      if (lead) {
        for (const opt of lead.options) opt.disabled = removed.includes(opt.value);
        if (removed.includes(lead.value)) lead.value = "";
      }
      if (bottom) {
        for (const opt of bottom.options) {
          if (opt.value === "comparisons")
            opt.disabled = model.insights.length - removed.length < minComparisons;
          if (opt.value === "words")
            opt.disabled = !model.focus?.sections.some((s) =>
              s.words.some(
                (w) =>
                  !removed.some(
                    (n) =>
                      choices[n - 1].group === s.label &&
                      choices[n - 1].label.toLowerCase() === w.label.toLowerCase(),
                  ),
              ),
            );
        }
        if (!bottom.selectedOptions.length || bottom.selectedOptions[0].disabled)
          bottom.selectedIndex = Array.from(bottom.options).findIndex((opt) => !opt.disabled);
      }
      return {
        spotlight: lead?.value || undefined,
        omit: removed.join(",") || undefined,
        chart: chart?.value,
        bottom: bottom?.value || undefined,
        wordShare: shares?.value === "shares",
      };
    }
    function update() {
      const current = WrapModel.customize(structuredClone(model), picks());
      draft.textContent = WrapModel.caption(current);
    }
    box.onchange = update;
    update();
    button.onclick = () => show(false, decision, picks());
    el("question").focus();
  }
  el("edit").onclick = () => {
    disable();
    (el("research").files.length ? el("research") : el("focus")).focus();
  };
  function disable() {
    hideChoices();
    version++;
    ready = null;
    el("report").disabled = true;
    el("wrap-report").replaceChildren();
    el("long").disabled = el("post").disabled = el("image").disabled = true;
    el("caption").textContent = "";
    el("notice").classList.remove("error");
    el("notice").textContent = "Generate your wrap to update the preview.";
    el("poster").getContext("2d").clearRect(0, 0, 2048, 2560);
  }
  function save(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function show(example = false, decision, settings) {
    disable();
    const ticket = version;
    el("notice").textContent = "Reading profiles locally…";
    try {
      const files = example
        ? [WrapExample.data]
        : await Promise.all([...el("files").files].map((f) => f.text()));
      const props = { demo: example, handle: el("handle").value };
      if (example) props.highlights = WrapExample.highlights;
      else if (el("research").files.length) {
        try {
          props.highlights = JSON.parse(
            (await el("research").files[0].text()).replace(/^\uFEFF/, ""),
          );
        } catch {
          throw Error("Check your highlights JSON and try again.");
        }
      }
      const chosen = example ? [] : WrapFocus.simple(el("focus").value);
      if (!example && chosen.length) {
        if (props.highlights?.focus)
          throw Error("Your research already includes groups. Clear the profile field.");
        props.highlights = { ...props.highlights, focus: chosen };
      }
      if (ticket !== version) return;
      const data = WrapData.analyze(files);
      let model = WrapModel.build(data, props);
      if (props.highlights?.focus) {
        const choice = WrapChoice.inspect(data, props.highlights.focus);
        if (choice.required && !decision) return ask(choice, model);
        if (decision === "top" && choice.different) {
          model = WrapModel.build(data, { ...props, highlights: { focus: choice.topFocus } });
        }
      }
      if (!example && !settings) return review(model, decision);
      if (settings) WrapModel.customize(model, settings);
      const draft = WrapModel.caption(model);
      const art = document.createElement("canvas");
      await paintWrap(art, model);
      if (ticket !== version) return;
      const poster = el("poster");
      if (settings) poster.scrollIntoView({ block: "nearest" });
      poster.getContext("2d").drawImage(art, 0, 0);
      poster.setAttribute("aria-label", draft);
      el("caption").textContent = draft;
      el("notice").textContent = example
        ? "Fictional demo · Choose your export to use your own data."
        : WrapModel.num(model.total) +
          " followers · " +
          WrapModel.num(model.withBio) +
          " bios · " +
          model.duplicates +
          " duplicates · " +
          model.skipped +
          " skipped. Review before sharing.";
      ready = model;
      WrapReport.render(model);
      el("report").disabled = false;
      el("long").disabled = el("post").disabled = el("image").disabled = false;
    } catch (e) {
      if (ticket !== version) return;
      el("notice").classList.add("error");
      el("notice").textContent = e.message;
    }
  }
  el("build").addEventListener("input", disable);
  el("build").addEventListener("submit", (e) => {
    e.preventDefault();
    show();
  });
  el("demo").onclick = () => {
    el("build").reset();
    show(true);
  };
  el("image").onclick = () => el("poster").toBlob((b) => save("x-follower-wrap.png", b));
  el("post").onclick = () =>
    save(
      "x-draft.txt",
      new Blob([WrapModel.caption(ready) + "\n"], { type: "text/plain;charset=utf-8" }),
    );
  el("long").onclick = () =>
    save(
      "x-long-draft.txt",
      new Blob([WrapModel.fullPost(ready) + "\n"], { type: "text/plain;charset=utf-8" }),
    );
  el("report").onclick = () => window.print();
  show(true);
})();
