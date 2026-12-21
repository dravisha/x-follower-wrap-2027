#!/usr/bin/env node
// No network connections or X credentials needed. The browser gets only a summary.
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const { analyze } = require("../analysis.js");
const { build, caption, fullPost } = require("../model.js");
const demo = require("../examples/demo.js");

async function launch() {
  const { chromium } = require("playwright-core");
  const env = { ...process.env };
  delete env.APIFY_TOKEN;
  delete env.X_BEARER_TOKEN;
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, env });
    } catch {
      /* Try the next installed Chromium browser. */
    }
  }
  throw Error(
    "Install Chrome or Edge, or run npx playwright-core install chromium. You can also open index.html directly.",
  );
}

async function run() {
  const { values } = parseArgs({
    options: {
      input: { type: "string", multiple: true },
      handle: { type: "string" },
      highlights: { type: "string" },
      out: { type: "string", default: "private/wrap" },
      demo: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "node scripts/generate.cjs --input FILE [--input FILE] [--handle USER] [--highlights FILE] [--out NEW_FOLDER]\nUse --demo alone for fictional data.",
    );
    return;
  }
  if (values.demo && (values.input || values.highlights || values.handle))
    throw Error("Use --demo separately from real inputs.");
  if (!values.demo && !values.input) throw Error("Choose --input FILE or --demo.");
  const folder = path.resolve(values.out);
  if (fs.existsSync(folder)) throw Error("Choose a new --out directory to preserve previous files.");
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
  const m = build(analyze(input), { demo: values.demo, handle: values.handle, highlights });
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
  const write = (name, v) => fs.writeFileSync(path.join(folder, name), v, { mode: 0o600, flag: "wx" });
  write("wrap.png", Buffer.from(img, "base64"));
  write("report.pdf", pdf);
  write("post.txt", caption(m) + "\n");
  write("post-long.txt", fullPost(m) + "\n");
  write("summary.json", JSON.stringify(m, null, 2) + "\n");
  console.log("Wrote report.pdf, wrap.png, post.txt, post-long.txt and summary.json to", values.out);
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
