// Exercise the pre-render conversation without a browser, token or network.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const groups = "Writers, Engineers, Learners";
const batches = [
  [36, "engineer robotics"],
  [24, "engineer"],
  [32, "writer books"],
  [8, "writer"],
  [10, "student climate"],
  [20, "student"],
  [50, "founder"],
  [10, "machine learning"],
  [5, "student of life"],
  [5, "exploring"],
  [20, ""],
];

function review(t, sample = batches) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "wrap review "));
  t.after(() => fs.rmSync(cwd, { force: true, recursive: true }));
  const rows = sample.flatMap(([count, bio]) =>
    Array.from({ length: count }, () => ({ name: "HiddenAlias", bio })),
  );
  rows.forEach((r, i) => (r.handle = "private_" + i));
  const original = JSON.stringify(rows);
  fs.writeFileSync(path.join(cwd, "data.json"), original);
  const env = { ...process.env };
  delete env.APIFY_TOKEN;
  delete env.X_BEARER_TOKEN;
  // Keep the real CLI and arguments. Fail rather than starting Chromium if a
  // preview accidentally gets through to the final renderer.
  const guard = [
    'import { createRequire } from "node:module";',
    'const browser = createRequire(process.argv[1])("./browser.cjs");',
    'browser.launch = () => { throw Error("Unexpected browser launch"); };',
  ].join("\n");
  const preload = "data:text/javascript," + encodeURIComponent(guard);
  return (expected, ...args) => {
    const entry = path.resolve(__dirname, "../scripts/generate.cjs");
    const result = spawnSync(
      process.execPath,
      ["--import", preload, entry, "--input", "data.json", "--out", "wrap", ...args],
      { cwd, env, timeout: 10000, encoding: "utf8" },
    );
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    assert.doesNotMatch(output, /HiddenAlias|private_\d+|Unexpected browser launch/i);
    assert.equal(result.status, expected, output);
    assert.deepEqual(fs.readdirSync(cwd), ["data.json"]);
    assert.equal(fs.readFileSync(path.join(cwd, "data.json"), "utf8"), original);
    return output;
  };
}

test("default CLI preview ranks actual matches, explains Students and invites a choice", (t) => {
  const run = review(t);
  const text = run(0, "--focus", groups);
  assert.equal(run(0, "--focus", groups, "--preview"), text);
  assert.match(text, /220 profiles.*200 nonempty bios/);
  assert.match(text, /Engineers\s+30\.0%[\s\S]*Writers\s+20\.0%[\s\S]*Students\s+15\.0%/);
  assert.match(text, /student, undergrad, PhD candidate/);
  assert.match(text, /Founders\s+25\.0%/);
  assert.match(text, /Engineers, Writers, and Students.*Engineers, Founders, and Writers.*mix\?/);
  assert.equal((text.match(/\?/g) || []).length, 1);
  const confirmed = run(0, "--focus", groups, "--preview", "--groups", "selected");
  const switched = run(0, "--focus", groups, "--preview", "--groups", "top");
  assert.match(confirmed, /Engineers.*employers.*\?/);
  assert.match(confirmed, /Students.*fields of study.*\?/);
  assert.doesNotMatch(confirmed, /mix\?|Should I feature/);
  assert.match(switched, /Founders.*company/);
  assert.doesNotMatch(switched, /Students.*fields of study/);
  assert.match(
    confirmed,
    /1\. Writers.*Books.*\n\s*2\. Engineers.*Robotics.*\n\s*3\. Students.*Climate/,
  );
});

test("draft and final both pause for a larger unselected role or a narrowed label alone", (t) => {
  const run = review(t);
  const narrow = review(t, [
    [1, "undergrad"],
    [4, "exploring"],
    [2, "machine learning"],
  ]);
  for (const mode of ["--draft", "--final"]) {
    const larger = run(2, mode, "--focus", "Writers, Engineers, Students");
    assert.match(larger, /Founders.*matched more bios than Students/);
    assert.match(larger, /--groups selected.*--groups top/);
    const renamed = narrow(2, mode, "--focus", "Learners");
    assert.match(renamed, /Students\s+14\.3%/);
    assert.match(renamed, /Students.*specific skill\?/);
  }
});

test("draft respects the approved lineup and only asks for copy edits", (t) => {
  const run = review(t);
  const chosen = run(0, "--draft", "--focus", groups, "--groups", "selected");
  const largest = run(0, "--draft", "--focus", groups, "--groups", "top");
  for (const copy of [chosen, largest]) {
    assert.match(copy, /What would you keep, cut or swap\?/);
    assert.doesNotMatch(copy, /Should I feature.*switch to.*mix\?/);
    assert.match(copy, /Engineers.*30\.0%/);
  }
  assert.match(chosen, /Students.*15\.0%/);
  assert.match(largest, /Founders.*25\.0%/);
  assert.doesNotMatch(largest, /Students.*15\.0%/);
});

test("spotlight and omissions refer to original preview numbers", (t) => {
  const run = review(t);
  const draft = ["--draft", "--focus", groups, "--groups", "selected"];
  const pie = run(0, ...draft, "--spotlight", "2", "--bottom", "fields");
  assert.match(pie, /60\.0%.*Robotics[\s\S]*Fields in my audience/);
  assert.doesNotMatch(pie.split("Private review notes")[0], /80\.0%/);
  const promoted = run(0, ...draft, "--spotlight", "2", "--bottom", "comparisons");
  assert.match(promoted, /60\.0%.*Robotics[\s\S]*80\.0%/i);
  const copy = run(0, ...draft, "--spotlight", "3", "--omit", "1,2");
  assert.match(copy, /33\.3%.*Climate|Climate.*33\.3%/i);
  assert.doesNotMatch(copy, /80\.0%|60\.0%/);
  for (const args of [
    ["--spotlight", "4"],
    ["--omit", "4"],
    ["--spotlight", "2", "--omit", "1,2"],
  ]) {
    assert.match(run(1, ...draft, ...args), /highlight|spotlight|omit/i);
  }
});

test("conflicting review modes and group definitions stop before reading a second file", (t) => {
  const run = review(t);
  for (const args of [
    ["--preview", "--draft"],
    ["--preview", "--final"],
    ["--draft", "--final"],
  ]) {
    assert.match(run(1, ...args), /--preview.*--draft.*--final/);
  }
  const conflict = run(1, "--focus", groups, "--highlights", "missing.json");
  assert.match(conflict, /--focus.*--highlights/);
});

test("surprise me starts discovery and leaves the next group choice open", (t) => {
  const run = review(t);
  const scan = run(0, "--preview");
  assert.equal(run(0, "--focus", " Surprise me! ", "--preview"), scan);
  assert.match(
    scan,
    /Largest follower profile groups found[\s\S]*Engineers[\s\S]*Founders[\s\S]*Writers/,
  );
  assert.doesNotMatch(scan, /surprise me/i);
  const revised = run(0, "--focus", "Students", "--groups", "selected", "--preview");
  assert.match(revised, /Students.*fields of study/);
  assert.doesNotMatch(revised, /Engineers.*employers|Founders.*company/);
});

test("delegating keeps the same largest groups through the text draft and skips optional questions", (t) => {
  const run = review(t);
  for (const args of [["--focus", "you know best"], ["--delegate"]]) {
    const preview = run(0, ...args, "--preview");
    assert.match(
      preview,
      /Largest follower profile groups found[\s\S]*Engineers +30\.0%[\s\S]*Founders +25\.0%[\s\S]*Writers +20\.0%/,
    );
    assert.doesNotMatch(preview, /Choose what to investigate|groups you chose|mix\?/);
    const draft = run(0, ...args, "--draft");
    assert.match(draft, /Engineers · 30\.0%[\s\S]*Founders · 25\.0%[\s\S]*Writers · 20\.0%/);
    assert.doesNotMatch(draft, /Students · 15\.0%/);
  }
  const kept = run(0, "--focus", "Writers, Engineers, Students", "--delegate", "--draft");
  assert.match(kept, /Students · 15\.0%/);
  assert.doesNotMatch(kept, /Founders · 25\.0%/);
});
