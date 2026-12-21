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
    ? ["--input", input, "--handle", "creative_demo", "--highlights", "examples/creative.json"]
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
  assert.ok((pdf.match(/\/Type\s*\/Page\b/g) || []).length >= 2, "Expected a multipage report");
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
    await page.waitForSelector("#image:enabled", { timeout: 5000 });
    return page.evaluate(() => ({
      poster: window.labels.join("\n"),
      report: document.querySelector("#wrap-report").textContent,
      post: document.querySelector("#caption").textContent,
    }));
  }
  const disjoint = await preview("Name,Bio\nA,writer\nB,engineer", "Writers, Engineers");
  assert.match(disjoint.poster, /Share of 2 bios/);
  assert.doesNotMatch(disjoint.poster, /groups overlap/i);
  assert.match(disjoint.post, /no bio matched more than one/i);
  assert.match(disjoint.report, /0 matched two or more/);

  const overlapping = await preview(
    "Name,Bio\nA,writer and engineer\nB,engineer",
    "Writers, Engineers",
  );
  assert.match(overlapping.poster, /Groups overlap/);
  assert.match(overlapping.report, /1 matched two or more/);

  const contacts = await preview(
    "Name,Bio\nA,art@amazon.invalid\nB,Founder’s office\nC,https://example.invalid/@OpenAI",
    "",
  );
  assert.doesNotMatch(contacts.poster, /Topics overlap|Amazon|OpenAI|Startups & founders/);
  assert.doesNotMatch(contacts.report, /Amazon|OpenAI|Startups & founders/);
  assert.deepEqual(failures, []);
});
