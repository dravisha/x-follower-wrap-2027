// A fresh clone can start the agent conversation before npm ci or any login.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const publishedPrompt =
  "Clone and run https://github.com/dravisha/x-follower-wrap-2027 with free Apify credits only. Ask for my handle and which groups of followers I’m curious about. Turn the surprises into a PDF, graphic and punchy tweet.";

function start(t, args = [], status = 0) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "wrap start "));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const guard = [
    'import { Socket } from "node:net";',
    'Socket.prototype.connect = () => { throw Error("Unexpected network access") };',
    'globalThis.fetch = () => { throw Error("Unexpected fetch") };',
  ].join("\n");
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "data:text/javascript," + encodeURIComponent(guard),
      path.join(root, "scripts/generate.cjs"),
      ...args,
    ],
    { cwd, timeout: 5000, encoding: "utf8", env: { PATH: process.env.PATH } },
  );
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  assert.deepEqual(fs.readdirSync(cwd), []);
  return result.stdout + result.stderr;
}

test("the published prompt takes both agents to the current workflow", () => {
  const readme = read("README.md");
  const prompts = [...readme.matchAll(/```text\r?\n([\s\S]*?)\r?\n```/g)].map((m) => m[1]);
  assert.deepEqual(prompts, [publishedPrompt]);
  assert.ok(readme.indexOf("](AGENTS.md)") > 0);
  assert.match(read("CLAUDE.md"), /^@AGENTS\.md\s*$/m);
  const scripts = JSON.parse(read("package.json")).scripts;
  assert.equal(scripts.start, "node scripts/generate.cjs");
  assert.equal(scripts.wrap, scripts.start);
});

test("bare startup asks only for the two missing answers and hands off to chat", (t) => {
  const text = start(t);
  const opener = read("AGENTS.md")
    .split("\n")
    .find((line) => line.startsWith("> "));
  assert.ok(text.includes(opener.slice(2)));
  assert.equal(text.match(/\?/g).length, 1);
  assert.match(text, /AGENTS\.md.*chat/);
  assert.match(text, /free Apify credits.*verify.*approval.*full infographic text/);
  assert.doesNotMatch(text, /--input|--demo|token|CSV|upload|account|password|Wrote /i);
});

test("partial starts skip supplied answers and never echo user input", (t) => {
  const handle = start(t, ["--handle", "@example"]);
  assert.match(handle, /Which types of followers/);
  assert.doesNotMatch(handle, /X handle|@example/);
  const focus = start(t, ["--focus", "Musicians"]);
  assert.match(focus, /What’s your X handle\?/);
  assert.doesNotMatch(focus, /Which types|Musicians/);
  const both = start(t, ["--handle", "example", "--focus", "surprise me"]);
  assert.doesNotMatch(both, /\?|example/);
  assert.match(both, /step 2/);
});

test("explicit generation with missing data remains an error", (t) => {
  assert.match(start(t, ["--final"], 1), /needs --input FILE/);
});

test("different starter wording hands off to the same conversation without echoing the prompt", (t) => {
  const opening = start(t);
  for (const text of [
    publishedPrompt,
    "run this for me",
    "Who follows me on Twitter?",
    "Quiero conocer mejor a mis seguidores de X",
    "Give me an audience report. Keep this private. Do not run --final.",
  ])
    assert.equal(start(t, [text]), opening);
  assert.match(opening, /only for a new wrap/);
  assert.match(opening, /follow-ups.*current step/i);
});

test("a starter can carry the answers the coding agent already knows", (t) => {
  const handle = start(t, ["Make my wrap", "--handle", "@sample"]);
  assert.match(handle, /Which types of followers/);
  assert.doesNotMatch(handle, /X handle|@sample/);
  const delegated = start(t, ["You choose the groups", "--focus", "surprise me"]);
  assert.match(delegated, /What’s your X handle\?/);
  assert.doesNotMatch(delegated, /Which types/);
  const both = start(t, ["Wrap my followers", "--focus", "Writers", "--handle", "sample"]);
  assert.doesNotMatch(both, /\?|Writers|sample/);
  assert.match(both, /step 2/);
});

test("starter wording cannot silently trigger execution flags", (t) => {
  for (const flag of ["--final", "--demo", "--draft"]) {
    const text = start(t, ["PrivateStarter", flag], 1);
    assert.match(text, /starter text separately/);
    assert.doesNotMatch(text, /PrivateStarter|Wrote /);
  }
});

test("profile links and delegation skip answered questions without opening the link", (t) => {
  const { profileHandle } = require("../model");
  for (const url of [
    "https://x.com/test_A?s=21",
    "twitter.com/test_A/",
    "https://mobile.twitter.com/test_A#home",
  ]) {
    assert.equal(profileHandle(url), "test_A");
    const text = start(t, ["--handle", url, "--delegate"]);
    assert.doesNotMatch(text, /\?|test_A/);
    assert.match(text, /Apify Free.*timing.*approval/);
  }
  for (const url of [
    "https://x.com/home",
    "https://x.com/test_A/status/123",
    "https://x.com.example.com/test_A",
    "https://twitter.com@other.test/test_A",
  ])
    assert.throws(() => profileHandle(url), /direct X profile link/);
});
