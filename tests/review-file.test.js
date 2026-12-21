const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const entry = path.resolve(__dirname, "../scripts/generate.cjs");

function trial(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "wrap review "));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const file = (name) => path.join(cwd, name);
  const read = (name) => fs.readFileSync(file(name), "utf8");
  fs.writeFileSync(
    file("data.csv"),
    "name,bio\nSecretOne,Engineer\nSecretTwo,Engineer\nSecretThree,Writer\nSecretFour,Investor\nSecretFive,Writer\nSecretSix,Writer\nSecretSeven,",
  );
  const guard =
    "require(" +
    JSON.stringify(require.resolve("../scripts/browser.cjs")) +
    ').launch = () => {throw Error("Startup blocked by test")};';
  fs.writeFileSync(file("blocked.cjs"), guard);
  function run(expected, ...argv) {
    const result = spawnSync(
      process.execPath,
      [
        "--require",
        "./blocked.cjs",
        entry,
        "--input",
        "data.csv",
        "--handle",
        "test",
        "--fictional",
        "--focus",
        "Engineers, Investors",
        ...argv,
      ],
      { cwd, timeout: 15000, encoding: "utf8", env: { PATH: process.env.PATH } },
    );
    assert.ifError(result.error);
    const text = result.stdout + result.stderr;
    assert.equal(result.status, expected, text);
    assert.doesNotMatch(text, /Secret/);
    return text;
  }
  return { run, file, read };
}

test("one comparison line per requested and larger group, with a finding or a gap", (t) => {
  const { run, file, read } = trial(t);
  const name = "private/compare.txt";
  const text = run(0, "--preview", "--review-file", name);
  const copy = read(name);
  assert.ok(text.trimEnd().endsWith(copy.trimEnd()));
  assert.match(text, /WAIT for a reply/);
  assert.doesNotMatch(text, /--groups selected/);
  assert.match(copy, /Fictional demo.*7 profiles.*6 nonempty bios/);
  const rows = copy.split("\n").filter((line) => line.startsWith("•"));
  assert.equal(rows.length, 3);
  assert.match(rows[0], /Engineers +33.3% .* · .{10}/);
  assert.match(rows[1], /Investors +16.7% .* · .{10}/);
  assert.match(rows[2], /Writers +50.0% .* · .{10}/);
  assert.doesNotMatch(copy, /Secret|Matching terms|--groups/);
  assert.equal(copy.match(/\?/g).length, 1);
  run(2, "--draft", "--review-file", "private/draft.txt");
  assert.ok(!fs.existsSync(file("private/draft.txt")));
  const agreed = run(0, "--preview", "--groups", "selected", "--review-file", "private/agreed.txt");
  assert.ok(agreed.includes(read("private/agreed.txt")));
  assert.match(agreed, /Choose what to investigate/);
  assert.doesNotMatch(agreed, /Possible highlights|Matching terms|Across the audience|--draft/);
  assert.ok(!fs.existsSync(file("private/wrap")));
});

test("approval checks every graphic row and a blocked browser still exports both files", (t) => {
  const { run, file, read } = trial(t);
  const args = ["--groups", "top", "--review-file", "private/art.txt"];
  assert.match(run(1, "--final", ...args), /Missing reviewed text/);
  const text = run(0, "--draft", ...args);
  const copy = read("private/art.txt");
  assert.equal(
    copy.trim(),
    text.split("Private review notes")[0].split("\n").slice(1).join("\n").trim(),
  );
  assert.match(copy, /\[Header\][\s\S]*Fictional demo[\s\S]*\[Footnote\][\s\S]*Fictional data/);
  assert.doesNotMatch(copy, /Secret|review notes|keep, cut or swap|Other angles/i);
  assert.equal(run(0, "--draft", ...args), text);
  const edited = copy.replace("50.0%", "99.9%");
  assert.notEqual(copy, edited);
  fs.writeFileSync(file("private/art.txt"), edited);
  assert.match(run(1, "--final", ...args), /differs from the reviewed text/);
  assert.match(run(1, "--draft", ...args), /already exists/);
  assert.equal(read("private/art.txt"), edited);
  assert.ok(!fs.existsSync(file("private/wrap")));
  fs.writeFileSync(file("private/art.txt"), copy);
  assert.match(run(1, "--final", ...args, "--renderer", "browser"), /Startup blocked by test/);
  const final = run(0, "--final", ...args);
  assert.match(final, /Browser unavailable/);
  const png = fs.readFileSync(file("private/wrap/wrap.png"));
  assert.equal(png.readUInt32BE(16), 2048);
  assert.equal(png.readUInt32BE(20), 2560);
  assert.match(read("private/wrap/report.pdf"), /^%PDF-/);
  for (const name of ["post.txt", "post-long.txt", "summary.json"]) {
    const text = read("private/wrap/" + name);
    assert.match(text, /Fictional demo/);
    assert.doesNotMatch(text, /Secret/);
  }
});

test("choosing keywords under reviewed stories keeps every achievement", () => {
  const { build, customize } = require("../model");
  const { analyze } = require("../analysis");
  const { simple } = require("../focus");
  const { infographicDraft } = require("../render");
  const focus = simple("Writers, Actors, Researchers");
  const records = ["Writer", "Actor", "Researcher"].flatMap((bio, i) =>
    [0, 1].map((j) => ({ handle: "mock_" + i + "_" + j, bio: bio + " on radio" })),
  );
  const milestones = focus.map(({ label }, i) => ({
    handle: "mock_" + i + "_0",
    field: label,
    group: label,
    fact: [
      "A book was translated into seven languages",
      "A film opened in five countries",
      "A paper received an award",
    ][i],
    roleSource: "https://test.invalid/credit/" + i,
    source: "https://test.invalid/source/" + i,
  }));
  const m = build(analyze([JSON.stringify(records)]), {
    demo: true,
    highlights: { focus, milestones },
  });
  customize(m, { bottom: "words" });
  const copy = infographicDraft(m)
    .flatMap((s) => s.rows)
    .join("\n");
  for (const { fact } of milestones) assert.ok(copy.includes(fact));
  assert.match(copy, /Most common keywords/);
});

test("standard reviewed draft is still checked if the agent drops the flag", (t) => {
  const { run, file } = trial(t);
  run(0, "--draft", "--groups", "top", "--review-file", "private/infographic.txt");
  assert.match(run(1, "--final", "--groups", "selected"), /differs from the reviewed text/);
  assert.ok(!fs.existsSync(file("private/wrap")));
});
