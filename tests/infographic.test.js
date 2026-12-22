const test = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas } = require("@napi-rs/canvas");
const { analyze } = require("../analysis");
const { simple } = require("../focus");
const { build, customize } = require("../model");
const { infographicDraft, paintWrap } = require("../render");
const { sheets } = require("../report");
const demo = require("../examples/demo");
// Register the production font and logo paths for actual glyph measurements.
require("../scripts/local-image.cjs");

const copy = (m) =>
  infographicDraft(m)
    .flatMap((s) => s.rows)
    .join("\n");

test("small exports show nonempty rows and use the actual bio denominator", () => {
  const data = analyze(["name,bio\na,Writer\nb,Designer\nc,"]);
  const m = build(data, { highlights: { focus: simple("Engineers, Writers, Designers") } });
  assert.match(copy(m), /Share of 2 bios[\s\S]*Writers · 50\.0%[\s\S]*Designers · 50\.0%/);
  assert.doesNotMatch(copy(m), /\b0\.0%|Engineers|Emoji|sample|No repeated/i);

  const single = build(analyze(["name,bio\na,Globetrotter"]));
  assert.match(copy(single), /1 follower analyzed.*1 had a bio[\s\S]*Share of 1 bio\b/);
  assert.doesNotMatch(copy(single), /\b0\.0%|Emoji|sample|1 profiles|1 bios/i);

  const few = build(analyze(["name,bio\na,Writers\nb,Writers\nc,🌎"]));
  assert.match(copy(few), /Number of bios containing each word[\s\S]*2 bios/);
  customize(few, { wordShare: true });
  assert.match(copy(few), /Share of bios containing each word[\s\S]*66\.7%/);
});

test("no generic fallback label or empty writing style becomes a headline", () => {
  const rows = Array.from({ length: 64 }, (_, i) => ({
    handle: "author_" + i,
    bio: i % 2 ? "Full stack developer" : "Full stack designer #art",
  }));
  const m = build(analyze([JSON.stringify(rows)]));
  const output = copy(m);
  assert.doesNotMatch(output, /\b0\.0%|Emoji|the word “stack”|sample/i);
});

async function measureTable(model) {
  const canvas = createCanvas(1, 1);
  const ctx = canvas.getContext("2d");
  const words = [],
    lines = [];
  const fill = ctx.fillText.bind(ctx),
    rect = ctx.fillRect.bind(ctx);
  ctx.fillText = (s, x, y, width) => {
    const box = ctx.measureText(s);
    words.push({
      s,
      top: y - box.actualBoundingBoxAscent,
      bottom: y + box.actualBoundingBoxDescent,
    });
    fill(s, x, y, width);
  };
  ctx.fillRect = (x, y, w, h) => {
    if (h <= 2 && w > 500) lines.push(y);
    rect(x, y, w, h);
  };
  await paintWrap(canvas, model);
  const label = words.find(({ s }) => s === model.founders.at(-1).label);
  const last = words.find(({ s }) => s === "05");
  const total = words.find(({ s }) => s === "Top five combined");
  assert.ok(label && last && total);
  const divider = lines.find((y) => y > label.top && y < total.top);
  assert.ok(
    divider - label.bottom >= 8,
    "The last company's descenders need space above the subtotal rule.",
  );
  assert.ok(total.top - divider >= 8, "The subtotal needs space below its rule.");
}

test("self-reported workplace, checked ranking and row 05 stay distinct with and without VC totals", async () => {
  const rows = JSON.parse(demo.data);
  for (let i = 0; i < 65; i++)
    rows.push({
      ...rows[0],
      user_id: String(3000 + i),
      screen_name: "company_" + i,
      description: "Engineer at Lantern AI",
    });
  const data = analyze([JSON.stringify(rows)]);
  const h = structuredClone(demo.highlights);
  h.employer = { label: "Lantern AI" };
  h.founders.at(-1).space = "Packaging & shipping";
  h.founders.at(-1).minimum = true;
  for (const vc of [true, false]) {
    if (!vc) delete h.investors;
    const m = build(data, { demo: true, highlights: h });
    assert.ok(m.employer.fact.includes("65"));
    assert.ok(infographicDraft(m)[0].rows.join(" ").includes(m.employer.fact));
    for (const output of [copy(m), JSON.stringify(sheets(m))]) {
      assert.match(output, /Top five founders among those checked/);
      assert.ok(output.includes(m.employer.fact));
      assert.doesNotMatch(output, /company_\d/);
    }
    await measureTable(m);
  }
});

test("the fifth row fits even when a linked work above reduces the available height", async () => {
  const record = {
    handle: "demo_26",
    group: "Writers",
    source: "https://test.invalid/award",
    roleSource: "https://test.invalid/role",
  };
  const h = structuredClone(demo.highlights);
  h.focus = simple("Writers, Founders");
  h.founders.at(-1).space = "Packaging & shipping";
  h.milestones = [{ ...record, field: "Publishing", fact: "A writer won a research prize" }];
  h.works = [
    {
      ...record,
      kind: "paper",
      title: "Early Readers in Fiction",
      context: "Learning Review",
      year: 2024,
      asOf: "2025-01-01",
    },
  ];
  const m = build(analyze([demo.data]), { demo: true, highlights: h });
  customize(m, { lead: "Writers" });
  assert.match(copy(m), /Early Readers in Fiction[\s\S]*Learning Review/);
  await measureTable(m);
});

test("rounding does not erase a real match or imply universal coverage", () => {
  const { percent } = require("../model");
  assert.equal(percent(1, 12000), "<0.1%");
  assert.equal(percent(11999, 12000), ">99.9%");
  assert.equal(percent(12000, 12000), "100.0%");
  assert.equal(percent(17, 30), "56.7%");
});
