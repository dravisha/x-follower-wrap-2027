// The network boundary is stubbed. Only the installed icon catalog is read.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { analyze } = require("../analysis");
const { build, customize, fullPost } = require("../model");
const { infographicDraft } = require("../render");
const { sheets } = require("../report");
const { rank, apply } = require("../workplaces");
const { provider } = require("../scripts/workplace-logos.cjs");
const { pathPng } = require("../scripts/brand-image.cjs");

const mark = pathPng("M0 0L24 0L24 24Z");
const sample = (...bios) =>
  analyze([JSON.stringify(bios.map((bio, i) => ({ handle: "hidden_" + i, bio })))]);
const rows = (orgs) =>
  sample(...orgs.flatMap((name, i) => Array(orgs.length - i).fill("Designer at " + name)));
const logos = (model) => model.logos.map(({ label }) => label);
const order = [
  "Sarvam AI",
  "Stripe",
  "Figma",
  "Amazon",
  "NVIDIA",
  "Shopify",
  "GitHub",
  "Uber",
  "Visa",
  "Netflix",
  "Spotify",
  "Google",
];

test("different audiences pick different top tens and never fetch eleventh-place artwork", async () => {
  const requested = [];
  const source = provider({
    fetchLogo: async (domain) => {
      requested.push(domain);
      return mark;
    },
  });
  for (const orgs of [order, [...order].reverse()]) {
    const data = rows(orgs);
    const m = build(data);
    const missing = await apply(m, data.profiles, {}, source);
    assert.deepEqual(missing, []);
    assert.deepEqual(logos(m), orgs.slice(0, 10));
    assert.deepEqual(
      m.logos.map((r) => r.count),
      [12, 11, 10, 9, 8, 7, 6, 5, 4, 3],
    );
    assert.equal(m.reviewed, false);
    assert.equal(m.logoBasis, "bios");
    customize(m, { bottom: "teams" });
    const grid = infographicDraft(m).find((s) => s.label === "Team logos");
    assert.deepEqual(grid.rows.slice(1), logos(m));
    const paper = JSON.stringify(sheets(m));
    assert.match(paper, /Self-reported in public bios/);
    for (const title of logos(m)) assert.ok(paper.includes(title));
    assert.doesNotMatch(paper + fullPost(m), /hidden_|sarvam\.ai|Reviewed affiliations/);
  }
  assert.deepEqual(requested, ["sarvam.ai"]);
});

test("company aliases are consistent across the headline and ranking, without counting fans or duplicates", async () => {
  const data = sample(
    "Engineer at Sarvam AI. SWE @SarvamAI",
    "Developer @SarvamAI",
    "Design at Sarvam",
    "Former engineer at Sarvam AI",
    "Fan of Sarvam AI",
    "SWE @SarvamAI",
  );
  data.profiles.at(-1).protected = true;
  const highlights = { employer: { label: "Sarvam AI" } };
  const m = build(data, { highlights });
  assert.equal(m.employer.current, 3);
  await apply(m, data.profiles, highlights, provider({ fetchLogo: async () => mark }));
  assert.equal(m.logos[0].count, 3);
  assert.deepEqual(logos(m), ["Sarvam AI"]);
  assert.doesNotMatch(JSON.stringify(m), /@SarvamAI|hidden_/i);
});

test("custom companies need evidence and their domains never come from profile URLs", async () => {
  const data = sample(
    "CTO at Fictional Labs",
    "Engineer at @FictionalTeam",
    "Researcher at Apple",
    "Researcher at Amazon",
    "Fan of Fictional Labs. https://bad.invalid",
    "Previously at Adobe",
  );
  const highlights = {
    workplaces: [
      { label: "Fictional Labs", aliases: ["@FictionalTeam"], domain: "fictional.example.org" },
      { label: "Apple", exclude: true },
      { label: "Absent", domain: "absent.example.org" },
    ],
    teams: [{ label: "Fictional Labs", handle: "hidden_0", roleSource: "https://roles.invalid/1" }],
  };
  const m = build(data, { highlights });
  const requests = [];
  const service = provider({
    fetchLogo: async (d) => {
      requests.push(d);
      return mark;
    },
  });
  await apply(m, data.profiles, highlights, service);
  assert.deepEqual(requests, ["fictional.example.org"]);
  assert.deepEqual(logos(m), ["Fictional Labs", "Amazon"]);
  assert.equal(m.logos[0].count, 2);
  assert.equal(m.hasReviewedRoles, true);
  assert.match(JSON.stringify(infographicDraft(m)), /Public bios and reviewed roles/);
  assert.doesNotMatch(JSON.stringify(m), /hidden_|example.org|roles.invalid|FictionalTeam/);
  await apply(m, data.profiles, highlights, service, "reviewed");
  assert.equal(m.reviewed, true);
  assert.equal(m.hasReviewedRoles, undefined);
  assert.deepEqual(logos(m), ["Fictional Labs"]);
  await apply(m, data.profiles, highlights, service, "off");
  assert.deepEqual(logos(m), []);
  assert.equal(m.logoBasis, undefined);
  for (const row of [
    { label: "Apple", count: 900 },
    { label: "Apple", domain: "https://bad.invalid/a" },
    { label: "Apple", png: mark },
  ])
    assert.throws(() => rank(data.profiles, { workplaces: [row] }));
  assert.throws(
    () => build(data, { highlights: { teams: [{ ...highlights.teams[0], handle: "other" }] } }),
    /follower/,
  );
});

test("failed artwork leaves the ranking intact and offline mode makes no network call", async () => {
  const data = rows(order);
  const m = build(data);
  let calls = 0;
  for (const offline of [false, true]) {
    const source = provider({
      offline,
      fetchLogo: async () => {
        calls++;
        throw Error("unavailable");
      },
    });
    const missing = await apply(m, data.profiles, {}, source);
    assert.deepEqual(logos(m), order.slice(1, 10));
    assert.deepEqual(
      missing.map((r) => r.label),
      ["Sarvam AI"],
    );
  }
  assert.equal(calls, 1);
});

test("CLI can draft and export a company outside the ten bundled logos, with no network or personal data", (t) => {
  const cwd = mkdtempSync(path.join(require("node:os").tmpdir(), "logo-cli-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(
    path.join(cwd, "bios.csv"),
    "handle,bio\nhidden_1,Engineer at Stripe\nhidden_2,Designer at Stripe\nhidden_3,Former designer at Adobe\nhidden_4,Engineer at Zoom\n",
  );
  const run = (...args) =>
    execFileSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent("globalThis.fetch=()=>process.exit(90);"),
        require.resolve("../scripts/generate.cjs"),
        "--input",
        "bios.csv",
        "--fictional",
        "--review-file",
        "draft.txt",
        "--renderer",
        "local",
        "--out",
        "wrap",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    );
  const draft = run("--draft");
  assert.match(draft, /Where my followers work.*Self-reported in public bios\nStripe\nZoom/);
  run("--final");
  const summary = readFileSync(path.join(cwd, "wrap", "summary.json"), "utf8");
  assert.deepEqual(logos(JSON.parse(summary)), ["Stripe", "Zoom"]);
  assert.doesNotMatch(summary, /hidden_|data:image|\.com\/|\.ai\/|roleSource/);
});
