// Offline end-to-end check. Run with node tests/wrap-smoke.cjs after npm ci.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const forbidden =
  /demo_\d+|example\.org|Example fund |PrivateAlias|hidden_id_|source\.invalid|83192740513|"profiles"\s*:/i;

// Transcript separators and line wraps are presentation details. Compare
// every visible word, number and label, in order, against the canvas calls.
function sameCopy(rows, rendered) {
  const normalize = (a) =>
    a
      .join(" ")
      .replace(/\s*·\s*|\s+/g, " ")
      .trim();
  assert.equal(normalize(rows), normalize(rendered));
}

function generate(t, creative) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wrap smoke "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "wrap");
  const file = (name) => path.join(out, name);
  const input = path.join(dir, "fictional.csv");
  if (creative) {
    fs.writeFileSync(
      input,
      [
        "user_id,screen_name,name,description,protected",
        '831927405131,hidden_id_1,PrivateAlias1,"Writer, designer of books",false',
        "831927405132,hidden_id_2,PrivateAlias2,Writer of a newsletter for teachers,false",
        "831927405133,hidden_id_3,PrivateAlias3,Freelance product designer,true",
        "831927405134,hidden_id_4,PrivateAlias4,Educator teaching online courses https://source.invalid,false",
        "831927405135,hidden_id_5,PrivateAlias5,,false",
      ].join("\r\n"),
    );
  }
  const args = creative
    ? [
        "--final",
        "--input",
        input,
        "--handle",
        "creative_demo",
        "--highlights",
        "examples/creative.json",
      ]
    : ["--demo"];
  const env = { ...process.env };
  delete env.X_BEARER_TOKEN;
  delete env.APIFY_TOKEN;
  const run = () =>
    spawnSync(process.execPath, ["scripts/generate.cjs", ...args, "--out", out], {
      cwd: root,
      encoding: "utf8",
      timeout: 60000,
      env,
    });
  const result = run();
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const read = (name) => fs.readFileSync(file(name), "utf8");
  const summary = read("summary.json");
  const model = JSON.parse(summary);
  const post = read("post.txt").trim();
  const long = read("post-long.txt").trim();
  assert.ok(post.length > 0 && post.length <= 280);
  assert.ok(long.length > 0);
  assert.doesNotMatch([result.stdout, result.stderr, summary, post, long].join("\n"), forbidden);
  const image = fs.readFileSync(file("wrap.png"));
  assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [2048, 2560]);

  if (creative) {
    assert.equal(model.demo, false);
    assert.equal(model.total, 5);
    assert.equal(model.withBio, 4);
    assert.equal(model.focus.total, 4);
    assert.equal(model.focus.overlap, 1);
    assert.deepEqual(
      model.themes.map(({ label, count }) => [label, count]),
      [
        ["Writers", 2],
        ["Designers", 2],
        ["Educators", 1],
      ],
    );
    for (const term of ["Writers", "Designers", "Educators"]) {
      assert.ok(long.toLowerCase().includes(term.toLowerCase()), term);
    }
    assert.equal(model.raised, null);
    assert.equal(model.aum, null);
    assert.doesNotMatch(post + long, /fictional demo|\$1\.8B|\$6\.4B/i);
  } else {
    assert.equal(model.demo, true);
    for (const label of [model.date, post, long]) assert.match(label, /fictional demo/i);
    assert.equal(model.raised, "$1.8B");
    assert.equal(model.aum, "$6.4B");
    assert.equal(model.logos.length, 10);
  }

  const files = fs.readdirSync(out).sort();
  const before = files.map((name) => fs.readFileSync(file(name)));
  const retry = run();
  assert.ifError(retry.error);
  assert.notEqual(retry.status, 0);
  assert.match(retry.stderr, /new --out|already exists|preserve previous/i);
  assert.deepEqual(fs.readdirSync(out).sort(), files);
  files.forEach((name, i) => assert.ok(fs.readFileSync(file(name)).equals(before[i]), name));

  assert.deepEqual(files, ["post-long.txt", "post.txt", "report.pdf", "summary.json", "wrap.png"]);
  const pdf = fs.readFileSync(file("report.pdf"), "latin1");
  assert.match(pdf, /^%PDF-/);
  assert.match(pdf, /%%EOF\s*$/);
  // Chromium emits one page dictionary per page. Exclude the /Pages tree node.
  assert.ok(
    (pdf.match(/\/Type\s*\/Page\b/g) || []).length === (creative ? 1 : 2),
    "Expected one page, or two with substantial research",
  );
  assert.doesNotMatch(pdf, forbidden);
}

test("CLI exports a clearly marked fictional wrap without overwriting prior output", (t) =>
  generate(t, false));
test("CLI exports only aggregates for a fictional CSV and creative highlights", (t) =>
  generate(t, true));

test("offline UI keeps the poster, report and draft consistent when groups don't overlap", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const { pathToFileURL } = require("node:url");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  const failures = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto(pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#image:enabled", { timeout: 5000 });

  // Capture the text sent to the canvas, including small footnotes.
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    window.labels = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      window.labels.push(text);
      return original.call(this, text, ...args);
    };
  });
  async function preview(contents, focus) {
    await page.evaluate(() => {
      window.labels = [];
    });
    await page
      .locator("#files")
      .setInputFiles({ name: "data.csv", mimeType: "text/csv", buffer: Buffer.from(contents) });
    await page.locator("#focus").fill(focus);
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector("#approve", { timeout: 5000 });
    const draft = await page.locator(".copy section div").allTextContents();
    assert.ok(draft.length > 0);
    await page.locator("#approve").click({ timeout: 5000 });
    await page.waitForSelector("#image:enabled", { timeout: 5000 });
    sameCopy(draft, await page.evaluate(() => window.labels));
    return page.evaluate(() => ({
      poster: window.labels.join("\n"),
      report: document.querySelector("#wrap-report").textContent,
      post: document.querySelector("#caption").textContent,
    }));
  }
  const disjoint = await preview("Name,Bio\nA,writer\nB,engineer", "Writers, Engineers");
  assert.match(disjoint.poster, /Share of 2 bios/);
  assert.doesNotMatch(disjoint.poster, /groups overlap/i);
  assert.doesNotMatch(disjoint.post, /no bio matched more than one/i);
  assert.doesNotMatch(disjoint.report, /Categories overlap/);
  assert.match(disjoint.report, /Selected groups/);

  const overlapping = await preview(
    "Name,Bio\nA,writer and engineer\nB,engineer",
    "Writers, Engineers",
  );
  assert.match(overlapping.poster, /Groups overlap/);
  assert.match(overlapping.report, /Categories overlap/);
  for (const text of [overlapping.poster, overlapping.report]) {
    assert.ok(text.indexOf("Engineers") < text.indexOf("Writers"));
    assert.doesNotMatch(text, /Inside these groups|Name a past role|Say "founding"/i);
  }

  const contacts = await preview(
    "Name,Bio\nA,art@amazon.invalid\nB,Founder’s office\nC,https://example.invalid/@OpenAI",
    "",
  );
  assert.doesNotMatch(contacts.poster, /Topics overlap|Amazon|OpenAI|Startups & founders/);
  assert.doesNotMatch(contacts.report, /Amazon|OpenAI|Startups & founders/);
  assert.deepEqual(failures, []);
});

test("browser withholds the graphic until lineup and draft approval and prints diverse fields", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(require("url").pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#image:enabled");
  const contents = [
    "name,bio",
    ...[
      "engineer",
      "actor",
      "singer",
      "writer",
      "investor",
      "student",
      "exploring machine learning",
    ].flatMap((s, i) =>
      Array.from(
        { length: [50, 40, 30, 25, 20, 3, 20][i] },
        (_, j) => "Test" + i + "_" + j + "," + s,
      ),
    ),
  ].join("\n");
  await page
    .locator("#files")
    .setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer: Buffer.from(contents) });
  await page.locator("#focus").fill("Students, Writers, Engineers");
  await page.evaluate(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    window.words = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.words.push(text);
      return fillText.call(this, text, ...rest);
    };
  });
  for (const which of ["selected", "top"]) {
    await page.locator("button[type=submit]").click();
    await page.locator("#" + which).waitFor({ timeout: 6000 });
    assert.match(
      await page.locator("#lineups").textContent(),
      /Engineers.*Writers.*Students.*Engineers.*Actors.*Musicians/,
    );
    assert.equal(await page.locator("#lineups .finding").count(), 5);
    assert.match(await page.locator("#selected").textContent(), /Engineers, Writers, and Students/);
    assert.match(await page.locator("#top").textContent(), /Engineers, Actors, and Musicians/);
    assert.ok(await page.locator("#report").isDisabled());
    await page.locator("#" + which).click();
    await page.locator("#approve").waitFor({ timeout: 5000 });
    assert.ok(await page.locator("#image").isDisabled());
    assert.equal(await page.locator(".sheet").count(), 0);
    assert.match(await page.locator("#question").textContent(), /full infographic in text/);
    const draftRows = page.locator(".copy section div");
    if (which === "top") {
      const picker = page.locator("select:has(option[value=shares])");
      await picker.selectOption("shares");
      assert.match(await page.locator(".copy").textContent(), /Share of bios containing/);
    }
    const draft = await draftRows.allTextContents();
    assert.match(draft.join(" "), /Who follows me on X\?.*Fields in my audience.*unclassified/);
    assert.deepEqual(await page.evaluate(() => window.words), []);
    await page.locator("#approve").click();
    await page.waitForSelector("#image:enabled");
    const labels = await page.evaluate(() => window.words);
    sameCopy(draft, labels);
    assert.ok(labels.includes("Fields in my audience"));
    assert.ok(labels.includes(which === "top" ? "Actors" : "Students"));
    assert.ok(!labels.includes("Inside these groups"));
    assert.equal(await page.locator(".sheet").count(), 1);
    await page.evaluate(() => (window.words = []));
  }
});

test("a creative audience gets three credited achievements and an honest field chart", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(require("url").pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#image:enabled");
  const result = await page.evaluate(async () => {
    const fields = [
      "researcher",
      "actor",
      "musician",
      "engineer",
      "founder",
      "artist",
      "actor and singer",
    ];
    const rows = fields.flatMap((bio, i) =>
      Array.from({ length: 20 - i }, (_, k) => ({ handle: "hidden_id_" + i + "_" + k, bio })),
    );
    const focus = WrapFocus.simple("Researchers, Actors, Musicians");
    const milestones = [
      "Co-author of an award-winning paper",
      "Appeared in three feature films",
      "A song reached No. 1",
    ].map((fact, i) => ({
      fact,
      group: focus[i].label,
      field: focus[i].label,
      handle: "hidden_id_" + i + "_0",
      roleSource: "https://source.invalid/a",
      source: "https://source.invalid/b",
    }));
    const m = WrapModel.build(WrapData.analyze([JSON.stringify(rows)]), {
      highlights: { focus, milestones },
    });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const values = [];
    const old = ctx.fillText.bind(ctx);
    ctx.fillText = (text, ...args) => {
      values.push(text);
      old(text, ...args);
    };
    await paintWrap(canvas, m);
    WrapReport.render(m);
    return {
      transcript: infographicDraft(m).flatMap((s) => s.rows),
      values: values.join(" "),
      pages: document.querySelectorAll(".sheet").length,
      pdf: document.querySelector("#wrap-report").textContent,
      missing: m.needsResearch,
    };
  });
  sameCopy(result.transcript, [result.values]);
  assert.equal(result.pages, 1);
  assert.deepEqual(result.missing, []);
  for (const copy of [result.values, result.pdf]) {
    assert.match(copy, /award-winning paper/);
    assert.match(copy, /feature films/);
    assert.match(copy, /No. 1/);
    assert.doesNotMatch(copy, forbidden);
  }
  assert.match(result.values, /Fields in my audience/);
  assert.match(result.values, /Multiple fields/);
});

test("a chosen finding stays visible when funding totals use both headline positions", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(require("url").pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#image:enabled");
  const labels = await page.evaluate(async () => {
    const rows = JSON.parse(WrapExample.data);
    for (let i = 0; i < 100; i++)
      rows.push({
        ...rows[0],
        user_id: String(i + 3000),
        screen_name: "additional" + i,
        description: i < 50 ? "engineer robotics" : "writer books",
      });
    const focus = WrapFocus.simple("Engineers, Writers");
    const model = WrapModel.build(WrapData.analyze([JSON.stringify(rows)]), {
      demo: true,
      highlights: { ...WrapExample.highlights, focus },
    });
    WrapModel.customize(model, { spotlight: "2", bottom: "comparisons" });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const text = [];
    ctx.fillText = (s) => text.push(s);
    await paintWrap(canvas, model);
    return {
      text,
      chosen: model.insights[0].label,
      transcript: infographicDraft(model).flatMap((s) => s.rows),
    };
  });
  sameCopy(labels.transcript, labels.text);
  assert.ok(labels.text.includes(labels.chosen));
  assert.ok(labels.text.includes("$6.4B") && labels.text.includes("$1.8B"));
});

test("CLI draft includes every canvas label and logo and no private review text", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(require("url").pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#image:enabled");
  for (const flag of [[], ["--word-shares"], ["--bottom", "fields"]]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/generate.cjs", "--demo", "--draft", ...flag],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    const [copy, review] = result.stdout.split("Private review notes · outside the infographic");
    assert.match(review, /What would you keep/);
    assert.doesNotMatch(copy, forbidden);
    assert.match(copy, /\$1\.8B[\s\S]*Top five founders among those checked.*Funding[\s\S]*\$6\.4B[\s\S]*\[Footnote\]/);
    assert.equal(copy.split("$1.8B").length,2,"funding total appears exactly once");
    if (flag.includes("fields")) {
      assert.match(copy, /Field breakdown/);
      assert.doesNotMatch(copy, /Team logos|OpenAI/);
    } else {
      assert.match(copy, /Team logos[\s\S]*OpenAI[\s\S]*Oracle/);
    }
    const rows = copy
      .trim()
      .split("\n")
      .slice(1)
      .filter((line) => line && !line.startsWith("["));
    const drawn = await page.evaluate(async (flag) => {
      const model = WrapModel.build(WrapData.analyze([WrapExample.data]), {
        demo: true,
        highlights: WrapExample.highlights,
      });
      WrapModel.customize(model, { wordShare: flag.includes("--word-shares"), bottom: flag[1] });
      const canvas = document.createElement("canvas");
      const labels = [];
      canvas.getContext("2d").fillText = (s) => labels.push(s);
      await paintWrap(canvas, model);
      return labels;
    }, flag);
    sameCopy(rows, drawn);
  }
});

test("print keeps reviewed logos visible and centers partial rows", async (t) => {
  const { launch } = require("../scripts/browser.cjs");
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  await page.emulateMedia({ media: "print" });
  await page.goto(require("node:url").pathToFileURL(path.join(root, "index.html")).href);
  for (const n of [1, 3, 5, 6, 7, 9, 10]) {
    const result = await page.evaluate(async (n) => {
      const model = WrapModel.build(WrapData.analyze([WrapExample.data]), {
        demo: true,
        highlights: { teams: WrapExample.highlights.teams.slice(0, n) },
      });
      WrapReport.render(model);
      await document.fonts.ready;
      WrapReport.checkLayout();
      const logos = document.querySelectorAll("#wrap-report .marks .brand svg path");
      const rows = new Map();
      for (const logo of logos) {
        const { x, y, width, height } = logo.ownerSVGElement.getBoundingClientRect();
        if (!width || !height || !logo.getBBox().width) throw Error("Empty logo");
        const at = Math.round(y);
        if (!rows.has(at)) rows.set(at, []);
        rows.get(at).push(x + width / 2);
      }
      const report = document.querySelector("#wrap-report .sheet").getBoundingClientRect();
      return {
        count: logos.length,
        pages: document.querySelectorAll("#wrap-report .sheet").length,
        offsets: [...rows.values()].map((r) => (r[0] + r.at(-1)) / 2 - (report.x + report.width / 2)),
      };
    }, n);
    assert.equal(result.count, n);
    assert.equal(result.pages, 1);
    assert.equal(result.offsets.length, n > 5 ? 2 : 1);
    assert.ok(result.offsets.every((offset) => Math.abs(offset) < 1));
  }
});
