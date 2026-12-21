const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { build, caption } = require("../model");
const { data, highlights } = require("../examples/demo");
const source = analyze([data]);
const report = (opts) => build(source, { demo: true, highlights: opts });

test("fictional preview is reproducible and doesn’t leak research links or individual identities", () => {
  assert.deepEqual(highlights, require("../examples/highlights.json"));
  const m = report(highlights);
  assert.equal(m.raised, "$1.8B");
  assert.equal(m.aum, "$6.4B");
  assert.equal(m.logos.length, 10);
  assert.ok(m.reviewed);
  assert.doesNotMatch(JSON.stringify(m), /demo_|example\.org|"profiles"|Example fund /);
  assert.ok(caption(m).length < 280);
});

test("only the five largest companies count, in descending order, accounting for lower bounds", () => {
  const more = structuredClone(highlights);
  more.founders.push({
    ...more.founders[0],
    handle: "demo_23",
    company: "Another",
    fundingUSD: 1e9,
    minimum: true,
  });
  const m = report(more);
  assert.equal(m.raised, "$2.73B+");
  assert.equal(m.founders.length, 5);
  assert.equal(m.founders[0].value, "$1B+");
  assert.equal(m.aum, "$6.4B");
});

test("private and missing accounts, duplicates, bad links, fake data and invalid amounts fail closed", () => {
  for (const patch of [
    { handle: "missing" },
    { company: "EXAMPLE 2" },
    { roleSource: "javascript:alert(1)" },
    { fundingUSD: 0 },
    { source: "" },
    { asOf: "2026-02-31" },
    { handle: "demo_3" },
  ]) {
    const wrong = structuredClone(highlights);
    Object.assign(wrong.founders[0], patch);
    assert.throws(() => report(wrong));
  }
  const changed = structuredClone(source);
  changed.profiles[0].protected = true;
  assert.throws(() => build(changed, { demo: true, highlights }), /protected/);
  assert.throws(() => build(source, { highlights }), /HTTPS/);
  assert.throws(() => build(source, { handle: "other" }), /different/);
});

test("basic wrap reports mentions without making employment or fundraising claims", () => {
  const m = build(source);
  assert.equal(m.reviewed, false);
  assert.equal(m.aum, null);
  assert.equal(m.raised, null);
  assert.equal(m.logos.length, 10);
  assert.ok(m.overlaps.length);
  assert.doesNotMatch(caption(m), /raised|managing/);
  const noBrands = build(analyze(["Name,Bio\nExample,Traveler\nTwo,\n"]));
  assert.equal(noBrands.logos.length, 0);
  assert.equal(noBrands.withBio, 1);
  assert.equal(noBrands.median, 1);
  assert.throws(() => build(analyze(["Name,Bio\nA,\n"])), /No bios/);
});

test("email addresses and links cannot populate company mentions or @mention statistics", () => {
  const data = analyze([
    JSON.stringify([
      { name: "Email", bio: "Write to art@amazon.invalid or nvidia@netflix.invalid" },
      { name: "Links", bio: "https://x.com/@openai www.anthropic.invalid/amazon" },
      { name: "Name", bio: "Engineer at Amazon. Formerly @NVIDIA and @NVIDIA" },
      { name: "Private", bio: "IBM at Oracle", protected: true },
    ]),
  ]);
  const m = build(data);
  assert.deepEqual(
    m.logos.map(({ label, count }) => [label, count]),
    [
      ["NVIDIA", 1],
      ["Amazon", 1],
    ],
  );
  assert.equal(m.writing.find((w) => w.label === "Mentions").count, 1);
  assert.equal(m.writing.find((w) => w.label === "Links").count, 1);
  const contacts = build(analyze(["Name,Bio\nA,art@amazon.invalid\nB,https://site.invalid/@NVIDIA"]));
  assert.deepEqual(contacts.logos, []);
  assert.equal(contacts.writing.find((w) => w.label === "Mentions").count, 0);
});
