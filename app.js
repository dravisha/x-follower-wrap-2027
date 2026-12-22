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
  function ask(choice, model, onSelect) {
    el("poster").hidden = true;
    el("choose").hidden = false;
    el("question").textContent = "Which follower profiles should the infographic feature?";
    el("reason").textContent = choice.reason;
    el("bases").textContent =
      "Share of " +
      WrapModel.num(model.withBio) +
      " nonempty bios. Groups can overlap. Match terms are examples.";
    el("review-note").hidden = !(
      choice.different &&
      (model.reviewed ||
        model.aum ||
        model.raised ||
        model.milestones.length ||
        model.works.length ||
        model.employer)
    );
    el("notice").textContent = "Compare the findings, then choose which profiles to feature.";
    const option = (id, heading, groups) => {
      const box = document.createElement("section");
      const title = document.createElement("h3");
      title.textContent = heading;
      box.append(title);
      for (const g of groups) {
        if (id === "top" && choice.selected.includes(g)) continue;
        const row = document.createElement("div");
        const pct = document.createElement("strong");
        pct.textContent = WrapModel.percent(g.count, model.withBio);
        const hint = document.createElement("small");
        hint.textContent = g.definition;
        const finding = document.createElement("small");
        finding.className = "finding";
        finding.textContent = g.insight;
        row.append(g.label, pct, hint, finding);
        box.append(row);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.id = id;
      button.textContent =
        "Feature " + new Intl.ListFormat("en").format(groups.map((g) => g.label));
      button.onclick = () => onSelect(id);
      box.append(button);
      el("lineups").append(box);
    };
    option(
      "selected",
      choice.narrowedStudents
        ? "Your chosen profiles with a narrower student definition"
        : "Follower profile groups you chose",
      choice.selected,
    );
    if (choice.different) option("top", "Other follower profiles that ranked higher", choice.top);
    el("question").focus();
  }
  // Keep this step text-only. Render the chart and report only on approval.
  function review(model, profiles = [], employer, missing = []) {
    hideChoices();
    el("poster").hidden = true;
    el("choose").hidden = false;
    el("question").textContent = "Review the full infographic in text";
    el("reason").textContent =
      "Here’s what will appear in the image, from the headline to the footnote. Section labels describe the layout.";
    el("bases").textContent = "";
    el("notice").textContent =
      "Change the options to update the text. The image will be generated after approval.";
    el("review-note").hidden = true;
    const box = el("decisions");
    box.hidden = false;
    const elText = (tag, text, parent = box) => {
      const item = document.createElement(tag);
      item.textContent = text;
      parent.append(item);
      return item;
    };
    const draft = elText("div", "");
    draft.setAttribute("aria-live", "polite");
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
    const workplaces = WrapEmployers.discover(
      profiles,
      model.employer && employer ? [employer] : [],
    );
    if (missing.length) {
      elText(
        "small",
        missing.length +
          " workplace logo" +
          (missing.length === 1 ? " was" : "s were") +
          " unavailable. Check company aliases and domains in the research file or use the online logo option.",
      );
    }
    if (workplaces.length) {
      const notes = elText("details", "");
      elText("summary", "Workplace leads from public bios · private", notes);
      elText(
        "p",
        "Review the bios before using a count. A mention alone cannot establish employment. Use the employer field in your highlights file to feature a reviewed name.",
        notes,
      );
      for (const item of workplaces) {
        elText(
          "p",
          item.label +
            " · " +
            item.current +
            " current role matches · " +
            item.mentions +
            " mentions",
          notes,
        );
      }
    }
    const story = WrapStory.plan(model);
    const headlineGroups = [...new Set(story.ordered.map((r) => r.group).filter(Boolean))];
    const headlineChoice =
      !story.collection &&
      (headlineGroups.length > 1 ||
        (headlineGroups.length && (model.raised || model.aum || model.employer)))
        ? select("Which story should lead?", [
            ["", "Suggested headline"],
            ...headlineGroups.map((group) => [group, group]),
          ])
        : null;
    const choices = story.headline ? [] : model.insights.slice(0, 5);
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
      !story.headline && model.focus && hasPairs && model.report.themes.length
        ? select("What else should the chart show?", [
            ["pairs", "Shared topics like " + model.overlaps[0].label],
            ["themes", "Broad themes like " + model.report.themes[0].label],
          ])
        : null;
    const formats = [];
    if (model.reviewed || model.logoBasis === "bios")
      formats.push(["teams", "Workplace logos · " + model.logos.length]);
    if (model.milestones.length && (model.raised || model.aum || model.reviewed))
      formats.push(["milestones", model.milestones.map((x) => x.field).join(" · ")]);
    if (model.topics.length >= 2) formats.push(["topics", "Other topics in follower bios"]);
    if (model.fields.diverse)
      formats.push(["fields", "Field breakdown · " + WrapModel.num(model.fields.total) + " bios"]);
    const minComparisons = model.raised && (model.aum || model.capital) ? 1 : 2;
    if (!story.headline && model.insights.length >= minComparisons)
      formats.push(["comparisons", "Group comparisons"]);
    if (
      story.headline &&
      model.milestones.length > 1 &&
      !model.raised &&
      !model.aum &&
      model.words.length
    )
      formats.push(["words", "All common keywords"]);
    else if (!story.headline && model.focus?.sections.some((s) => s.words.length))
      formats.push(["words", "Other words by group"]);
    const bottom =
      formats.length && !story.collection
        ? select("Which section should close the graphic?", [["", "Recommended"], ...formats])
        : null;
    const shares =
      !story.headline && model.words.length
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
    const checks = WrapEditorial.review(model);
    if (checks.issues.length) {
      const privateReview = elText("details", "");
      elText("summary", "Editorial checks · " + checks.issues.length + " to review", privateReview);
      for (const issue of checks.issues)
        elText(
          "p",
          [issue.group, issue.message, issue.action].filter(Boolean).join("  "),
          privateReview,
        );
      privateReview.open = true;
    }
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
    const button = elText("button", "Approve infographic and generate wrap →");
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
          if (opt.value === "words" && !story.headline)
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
        lead: headlineChoice?.value || undefined,
        spotlight: lead?.value || undefined,
        omit: removed.join(",") || undefined,
        chart: chart?.value,
        bottom: bottom?.value || undefined,
        wordShare: shares?.value === "shares",
      };
    }
    let current;
    function update() {
      current = WrapModel.customize(structuredClone(model), picks());
      draft.replaceChildren();
      for (const { label, rows } of infographicDraft(current)) {
        const section = elText("section", "", draft);
        elText("h3", label, section);
        for (const row of rows) elText("div", row, section);
      }
    }
    box.onchange = update;
    update();
    button.onclick = () => show(false, current);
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
    el("notice").textContent = "Review your audience to update the preview.";
    el("poster").getContext("2d").clearRect(0, 0, 2048, 2560);
  }
  function save(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function show(example = false, approved) {
    disable();
    const ticket = version;
    el("notice").textContent = approved
      ? "Generating your approved infographic…"
      : "Reading profiles locally…";
    try {
      // Keep the approved model fixed, even if a source file changes on disk.
      let model = approved;
      if (!approved) {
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
        const delegate = !example && WrapModel.delegatedFocus(el("focus").value);
        const chosen = example || delegate ? [] : WrapFocus.simple(el("focus").value);
        if (!example && chosen.length) {
          if (props.highlights?.focus)
            throw Error("Your research already includes groups. Clear the profile field.");
          props.highlights = { ...props.highlights, focus: chosen };
        }
        if (ticket !== version) return;
        const data = WrapData.analyze(files);
        model = WrapModel.build(data, props);
        if (delegate && !props.highlights?.focus) {
          const { topFocus } = WrapChoice.inspect(data, undefined, model);
          if (topFocus.length)
            model = WrapModel.build(data, {
              ...props,
              highlights: { ...props.highlights, focus: topFocus },
            });
        }
        async function prepare(selected, highlights) {
          try {
            hideChoices();
            el("notice").textContent = "Matching workplace logos…";
            const provider = await WrapBrowserLogos.load();
            if (ticket !== version) return;
            const missing = await WrapWorkplaces.apply(
              selected,
              data.profiles,
              highlights || {},
              provider,
            );
            if (ticket === version) review(selected, data.profiles, highlights?.employer, missing);
          } catch (error) {
            if (ticket !== version) return;
            el("notice").classList.add("error");
            el("notice").textContent = error.message;
          }
        }
        if (!example && props.highlights?.focus && !delegate) {
          const choice = WrapChoice.inspect(data, props.highlights.focus, model);
          if (choice.required)
            return ask(choice, model, (id) => {
              if (ticket !== version) return;
              if (id === "top" && choice.different) {
                const highlights = {
                  focus: choice.topFocus,
                  workplaces: props.highlights?.workplaces,
                };
                return prepare(WrapModel.build(data, { ...props, highlights }), highlights);
              }
              return prepare(model, props.highlights);
            });
        }
        if (!example) return prepare(model, props.highlights);
      }
      const draft = WrapModel.caption(model);
      const art = document.createElement("canvas");
      await paintWrap(art, model);
      if (ticket !== version) return;
      const poster = el("poster");
      if (approved) poster.scrollIntoView({ block: "nearest" });
      poster.getContext("2d").drawImage(art, 0, 0);
      poster.setAttribute(
        "aria-label",
        infographicDraft(model)
          .flatMap((s) => s.rows)
          .join(". "),
      );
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
      await Promise.all(
        [...document.querySelectorAll("#wrap-report img")].map((img) => img.decode()),
      );
      if (ticket !== version) return;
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
