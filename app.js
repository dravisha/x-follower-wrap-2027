(function () {
  "use strict";
  const el = (id) => document.getElementById(id);
  let ready = null;
  let version = 0;
  function disable() {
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
  async function show(example = false) {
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
          props.highlights = JSON.parse((await el("research").files[0].text()).replace(/^\uFEFF/, ""));
        } catch {
          throw Error("Check your highlights JSON and try again.");
        }
      }
      const chosen = WrapFocus.simple(el("focus").value);
      if (!example && chosen.length) {
        if (props.highlights?.focus)
          throw Error("Your research already includes groups. Clear the profile field.");
        props.highlights = { ...props.highlights, focus: chosen };
      }
      const model = WrapModel.build(WrapData.analyze(files), props);
      const draft = WrapModel.caption(model);
      const art = document.createElement("canvas");
      await paintWrap(art, model);
      if (ticket !== version) return;
      const poster = el("poster");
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
