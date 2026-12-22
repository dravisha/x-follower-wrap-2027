const test = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas } = require("@napi-rs/canvas");
const { build } = require("../model");
const { analyze } = require("../analysis");
const { infographicDraft, paintWrap } = require("../render");
const { sheets } = require("../report");
const { localReport } = require("../scripts/local-report.cjs");
const demo = require("../examples/demo");
// Use the same Inter font and vector library as the offline renderer.
require("../scripts/local-image.cjs");

function mockLogo(outline = false) {
  const image = createCanvas(64, 64);
  const ctx = image.getContext("2d");
  ctx.fillRect(0, 0, 64, 64);
  if (outline) ctx.clearRect(8, 8, 48, 48);
  return image.toDataURL("image/png");
}

function fixture(n, mixed = false) {
  const m = build(analyze([demo.data]), { demo: true, highlights: demo.highlights });
  const first = { key: "lantern", label: "Lantern AI", size: 72, count: 12, png: mockLogo() };
  m.logos = [first, ...m.logos.slice(0, n - 1)];
  m.reviewed = false;
  m.logoBasis = "bios";
  m.hasReviewedRoles = mixed;
  return m;
}

const logoRows = (m) => infographicDraft(m).find((s) => s.label === "Team logos")?.rows;

test("both poster layouts default to ranked logo grids, preserve vector marks and label their sources", async () => {
  for (const chosenFinding of [false, true]) {
    const m = fixture(10, chosenFinding);
    m.chosenFinding = chosenFinding;
    const caption = chosenFinding
      ? "Public bios and reviewed roles"
      : "Self-reported in public bios";
    assert.deepEqual(logoRows(m), [
      "Where my followers work · " + caption,
      ...m.logos.map((item) => item.label),
    ]);
    const canvas = createCanvas(1, 1);
    const ctx = canvas.getContext("2d");
    const labels = [];
    const fillText = ctx.fillText.bind(ctx);
    ctx.fillText = (s, x, y, w) => {
      if (m.logos.some((item) => item.label === s)) labels.push({ s, x, y });
      fillText(s, x, y, w);
    };
    await paintWrap(canvas, m);
    assert.deepEqual(
      labels.map((a) => a.s),
      m.logos.map((a) => a.label),
    );
    for (const { s, x, y } of labels) {
      const { data } = ctx.getImageData((x - 40) * 1.6, (y - 91) * 1.6, 128, 92);
      assert.ok(
        data.some((channel) => channel < 128),
        "Missing logo above " + s,
      );
    }
    m.bottom = "words";
    assert.equal(logoRows(m), undefined, "Respect an explicit choice to show other data");
  }
});

test("one- and two-page PDFs use embedded marks and small labels in ranked order", async () => {
  for (const n of [1, 4, 7, 10]) {
    const m = fixture(n, n > 5);
    if (n < 5) {
      m.founders = [];
      m.raised = m.aum = m.capital = null;
    }
    const pages = sheets(m);
    assert.equal(pages.length, n < 5 ? 1 : 2);
    const grid = pages
      .at(-1)
      .children.flatMap((node) => node.children)
      .find((node) => node.className === "marks");
    const caption = m.hasReviewedRoles
      ? "Public bios and reviewed roles"
      : "Self-reported in public bios";
    assert.ok(JSON.stringify(pages).includes(caption));
    assert.equal(grid.children.length, n);
    grid.children.forEach((cell, i) => {
      const item = m.logos[i];
      assert.equal(cell.children[0].text, item.label);
      if (item.png) assert.equal(cell.png, item.png);
      else assert.equal(cell.mark, globalThis.WrapMarks[item.key]);
    });
    const pdf = (await localReport(m)).toString("latin1");
    assert.match(pdf, /\/Subtype\s*\/Image\b/);
    assert.doesNotMatch(pdf, /data:image/);
    assert.equal(pdf.match(/\/Type\s*\/Page\b/g).length, pages.length);
  }
});

test("concurrent wraps with identical keys use their own embedded artwork", async () => {
  const first = fixture(1);
  const second = fixture(1);
  second.logos[0].png = mockLogo(true);
  const center = await Promise.all(
    [first, second].map(async (m) => {
      const canvas = createCanvas(1, 1);
      await paintWrap(canvas, m);
      return canvas.getContext("2d").getImageData(1024, 2160, 1, 1).data[0];
    }),
  );
  assert.deepEqual(center, [0, 255]);
  assert.equal(globalThis.WrapMarks.lantern, undefined);
});

test("logo renderers reject external artwork, raw SVG and missing marks", async () => {
  const m = fixture(1);
  for (const png of ["https://example.invalid/mark.png", "<svg/>", undefined]) {
    m.logos[0].png = png;
    assert.throws(() => sheets(m), /workplace logo/);
    await assert.rejects(paintWrap(createCanvas(1, 1), m), /workplace logo/);
  }
});
