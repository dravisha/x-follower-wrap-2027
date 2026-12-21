const test = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { analyze } = require("../analysis.js");
const { build } = require("../model.js");
const { localImage } = require("../scripts/local-image.cjs");
const demo = require("../examples/demo.js");

test("local PNG preserves monochrome text and all ten demo marks without a browser", async () => {
  const m = build(analyze([demo.data]), { demo: true, highlights: demo.highlights });
  // Exercise a glyph that can use a system color font.
  m.founders[0].label = "Space technology 🚀";
  const png = await localImage(m);
  assert.ok(Buffer.isBuffer(png));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const image = await loadImage(png);
  assert.deepEqual([image.width, image.height], [2048, 2560]);

  const canvas = createCanvas(image.width, image.height);
  canvas.getContext("2d").drawImage(image, 0, 0);
  const pixels = canvas.data();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] !== pixels[i + 1] || pixels[i] !== pixels[i + 2] || pixels[i + 3] !== 255)
      assert.fail("Expected opaque grayscale pixels throughout the poster");
  }

  // Sample the title, marks and footnote separately so missing assets fail
  // even when the chart bars and black band are present.
  function ink(left, top, width, height) {
    let count = 0;
    for (let y = top; y < top + height; y++)
      for (let x = left; x < left + width; x++)
        if (pixels[(y * image.width + x) * 4] < 128) count++;
    return count;
  }
  assert.ok(ink(80, 140, 1400, 150) > 20000, "title");
  assert.ok(ink(80, 2470, 1800, 64) > 1000, "footnote");
  assert.equal(m.logos.length, 10);
  m.logos.forEach(({ label }, i) => {
    const x = 187 + (i % 5) * 383;
    const y = 2056 + Math.floor(i / 5) * 197;
    assert.ok(ink(x, y, 140, 120) > 1000, label);
  });
});
