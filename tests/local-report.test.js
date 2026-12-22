const test = require("node:test");
const assert = require("node:assert/strict");
const { localReport } = require("../scripts/local-report.cjs");
const { sheets } = require("../report");
const { analyze } = require("../analysis");
const { build } = require("../model");
const demo = require("../examples/demo");

async function check(model, pages) {
  const pdf = await localReport(model);
  assert.ok(Buffer.isBuffer(pdf));
  const raw = pdf.toString("latin1");
  assert.match(raw, /^%PDF-/);
  assert.match(raw, /%%EOF\s*$/);
  assert.equal(raw.match(/\/Type\s*\/Page\b/g).length, pages);
  assert.match(raw, /\/FontFile2\b/);
  assert.match(raw, /\/ToUnicode\b/);
  const content = sheets(model).map((p) => JSON.stringify(p));
  assert.equal(content.length, pages);
  assert.doesNotMatch(content.join(" "), /demo_\d+|example\.org|Example fund |private_alias/i);
  return content;
}

test("local PDF shares the two fictional sheets and embeds selectable text", async () => {
  const model = build(analyze([demo.data]), { demo: true, highlights: demo.highlights });
  const pages = await check(model, 2);
  for (const page of pages) assert.match(page, /Fictional example/);
  assert.match(pages[0], /48 profiles analyzed.*42 nonempty bios/);
  assert.match(pages[1], /Top five founders among those checked.*\$1\.8B.*\$6\.4B/);
  for (const { label } of model.logos) assert.ok(pages[1].includes(label));
});

test("sparse and selected-group reports fit one page without private profile fields", async () => {
  const sample = analyze(["name,bio\nprivate_alias,Writer\nB,Designer\nC,"]);
  const [sparse] = await check(build(analyze(["name,bio\nprivate_alias,Globetrotter"])), 1);
  assert.match(sparse, /No recurring keywords yet/);
  const [page] = await check(
    build(sample, { highlights: require("../examples/creative.json") }),
    1,
  );
  assert.match(page, /Selected groups.*50\.0%.*Writers.*Designers/);
  assert.doesNotMatch(page, /Educators|\b0\.0%/);
  assert.doesNotMatch(page, /fictional/i);
});

test("unsupported PDF characters trigger a print alternative instead of missing glyphs", async () => {
  const data = analyze(["name,bio\nprivate_alias,作家"]);
  const focus = [{ label: "作家", terms: ["作家"] }];
  await assert.rejects(localReport(build(data, { highlights: { focus } })), /Chrome or Edge/);
});
