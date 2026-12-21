const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { analyze, normalizeBio, keywordCounts, bioSignals, hasFounderTerm } = require("../analysis.js");

const row = (extra = {}) => ({
  status: "success",
  source_screen_name: "SampleWrap",
  relationship_type: "followers",
  user_id: "871",
  screen_name: "Outline",
  name: "Example",
  description: "Building AI",
  ...extra,
});
const snapshot = (...rows) => analyze([JSON.stringify(rows)]);

test("both Apify schemas combine by ID, retain bio, and skip failure rows", () => {
  const result = analyze([
    JSON.stringify([row({ description: "" }), { status: "failed", failed_page: 3 }]),
    JSON.stringify({
      sourceUsername: "@samplewrap",
      listType: "followers",
      status: "ok",
      userId: "871",
      username: "NewOutline",
      name: "Edited",
      description: "An engineer",
    }),
    "source_screen_name,screen_name,description,protected\nSampleWrap,@outline,Software,true",
  ]);
  assert.equal(result.source, "SampleWrap");
  assert.equal(result.skipped, 1);
  assert.equal(result.duplicates, 2);
  assert.equal(result.protectedCount, 1);
  assert.deepEqual(result.profiles, [
    { id: "871", handle: "Outline", name: "Example", bio: "An engineer", protected: true },
  ]);
});

test("ID fallback works across file order and does not collapse distinct IDs", () => {
  const csv = "handle,bio\noutline,Marketing";
  const match = analyze([csv, JSON.stringify(row())]);
  assert.equal(match.total, 1);
  assert.equal(match.profiles[0].id, "871");
  const two = JSON.stringify([row(), row({ user_id: "872" })]);
  assert.equal(analyze([two]).total, 2);
  assert.throws(() => analyze([two, csv]), /multiple accounts/);
});

test("JSONL, JSON wrappers and CSV keep adjacent 64-bit IDs exact", () => {
  const result = analyze([
    '\uFEFF{"user_id":1000000000000000001,"bio":"value 1000000000000000002"}\n' +
      '{"user_id":1000000000000000002,"bio":"quote \\"1234567890123456789\\""}\n',
    "account_id,bio\r\n1000000000000000001,Developer",
    '{"data":{"items":[{"userId":"1000000000000000002","bio":"Developer"}]}}',
  ]);
  assert.deepEqual(
    result.profiles.map((p) => p.id),
    ["1000000000000000001", "1000000000000000002"],
  );
  assert.equal(result.profiles[1].bio, 'quote "1234567890123456789"');
  assert.equal(result.duplicates, 2);
});

test("BOM, multiline CSV, quotes, empty fields and same-name accounts", () => {
  const result = analyze([
    '\uFEFF"Name","Bio"\r\n"Example","AI, ""ML""\r\nrepeated"\r\nExample,\r\n\r\n',
  ]);
  assert.equal(result.source, "");
  assert.equal(result.total, 2);
  assert.equal(result.withBio, 1);
  assert.equal(result.duplicates, 0);
  assert.equal(result.profiles[0].bio, 'AI, "ML"\r\nrepeated');
  assert.deepEqual(result.words, []);
});

test("words and overlapping themes count once per bio and strip contact details", () => {
  const common = " @Example http://alpha.invalid/software contact@host.invalid shop.invalid/test";
  const result = snapshot(
    row({ description: "Building bUiLdiNg ＡＩ founder startup" + common }),
    row({ user_id: "123", screen_name: "Beta", description: "AI Building AI co-founder" + common }),
    row({ user_id: "124", screen_name: "Gamma", description: "Founder’s office" }),
    row({ user_id: "125", screen_name: "Delta", description: null }),
  );
  assert.equal(result.withBio, 3);
  assert.deepEqual(result.themes, [
    { label: "Startups & founders", count: 2 },
    { label: "AI & machine learning", count: 2 },
  ]);
  assert.deepEqual(result.words, [
    { label: "Founder", count: 3 },
    { label: "AI", count: 2 },
    { label: "Building", count: 2 },
  ]);
});

test("rejects following, mixed sources, malformed exports and empty results without data leakage", () => {
  for (const file of [
    [row({ relationship_type: "following" })],
    [{ listType: "following", username: "sample", description: "HiddenText" }],
    [row(), row({ source_screen_name: "HiddenText" })],
    [row({ source_user_id: "3" }), row({ source_user_id: "5" })],
    [{ status: "error" }],
    [{ name: "HiddenText", bio: [] }],
    [{ bio: "HiddenText" }],
    'name,bio\nExample,"HiddenText',
    "a,b\nHiddenText,foo",
    "name,bio\nExample,HiddenText,more",
    '[{"name":"HiddenText"',
    "name,username\nExample,HiddenText",
    " ",
    "[]",
  ]) {
    const text = typeof file === "string" ? file : JSON.stringify(file);
    assert.throws(
      () => analyze([text]),
      (err) => !err.message.includes("HiddenText"),
    );
  }
});

test("the classic script exports a working browser global without Node dependencies", () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../analysis.js"), "utf8"), sandbox);
  assert.equal(sandbox.WrapData.analyze(["Name,Bio\nSample,"]).total, 1);
});

test("all theme pairs are counted once per bio and sorted by count then label", () => {
  const result = analyze([
    "Name,Bio\nOne,AI founder engineer ML developer\nTwo,Startup engineering\nThree,AI investor",
  ]);
  assert.deepEqual(result.overlaps, [
    { label: "Startups + Engineering", count: 2 },
    { label: "AI + Investing", count: 1 },
    { label: "Engineering + AI", count: 1 },
    { label: "Startups + AI", count: 1 },
  ]);
  assert.deepEqual(snapshot(row()).overlaps, []);
});

test("non-English words and bare domains never turn into partial English keywords", () => {
  const bio = "Data résumé 博文coding project.test/path ai@example.invalid";
  const result = analyze(["Name\tBio\nOne\t" + bio + "\nTwo\t" + bio + "\nThree\t"]);
  assert.equal(result.total, 3);
  assert.equal(result.withBio, 2);
  assert.deepEqual(result.words, [{ label: "Data", count: 2 }]);
});

test("a subset of bios gets the same sanitized keywords as a standalone import", () => {
  const bios = [
    " ＡＩ  @sample Building building https://example.invalid/",
    "building AI @sample",
    "Rare",
  ];
  assert.equal(normalizeBio(bios[0]), "ai building building");
  const rows = bios.map((description, i) => row({ description, user_id: String(i + 1) }));
  assert.deepEqual(keywordCounts(bios), snapshot(...rows).words);
  assert.deepEqual(keywordCounts(bios), [
    { label: "AI", count: 2 },
    { label: "Building", count: 2 },
  ]);
  assert.deepEqual(keywordCounts([]), []);
});

test("long integer IDs survive alongside decimals, exponents and quoted numeric text", () => {
  const data = analyze([
    '[{"user_id":9888888888888888888,"score":-0.1234567890123456789,' +
      '"coords":[12345678901234567.002,12345678901234567e-18,3e-00000000000000012],' +
      '"description":"keeps \\"1.0000000000000001\\" and 20000000000000000e2"}]',
  ]);
  assert.equal(data.profiles[0].id, "9888888888888888888");
  assert.equal(data.profiles[0].bio, 'keeps "1.0000000000000001" and 20000000000000000e2');
});

test("company searches and X mentions exclude email and URL components", () => {
  const sample = bioSignals(
    "Art at @Sample_1, @Sample_2. Contact writer+art@amazon.invalid " +
      "or https://site.invalid/@fake www.example.invalid/Oracle netflix.invalid/social",
  );
  assert.deepEqual(sample.mentions, ["Sample_1", "Sample_2"]);
  assert.equal(sample.companyText, "Art at @Sample_1, @Sample_2. Contact or");
  assert.deepEqual(bioSignals("a@amazon.invalid"), { companyText: "", mentions: [] });
  assert.deepEqual(bioSignals("(@Solo),b@host.invalid @WayTooLongToBeAHandle").mentions, ["Solo"]);
  assert.deepEqual(bioSignals("Plain OpenAI text").mentions, []);
  assert.equal(bioSignals("Plain OpenAI text").companyText, "Plain OpenAI text");
});

test("founder terms and startup themes exclude office roles without removing other evidence", () => {
  for (const bio of [
    "Founder’s Office",
    "Founder’s-Office",
    "Founder´s Office",
    "Founders Office",
    "Founders’ Office",
    "Co-Founder’s Office",
    "COFOUNDERS' OFFICE",
    "co founder office",
    "Writer @founder",
  ]) {
    assert.equal(hasFounderTerm(bio), false, bio);
    assert.equal(
      snapshot(row({ description: bio })).themes.some((x) => x.label === "Startups & founders"),
      false,
      bio,
    );
  }
  for (const bio of [
    "founders",
    "Co-founder",
    "cofounders",
    "co founder",
    "Founder’s Office / now founder",
  ]) {
    assert.equal(hasFounderTerm(bio), true, bio);
    assert.equal(snapshot(row({ description: bio })).themes[0].label, "Startups & founders");
  }
  const startup = "Founder’s office at a startup";
  assert.equal(hasFounderTerm(startup), false);
  assert.equal(snapshot(row({ description: startup })).themes[0].label, "Startups & founders");
});
