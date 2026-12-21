const path = require("node:path");
const { createCanvas, GlobalFonts, setTextRenderer } = require("@napi-rs/canvas");
const { paintWrap } = require("../render.js");
require("../assets/marks.js");

// Use the same variable font, vector paths and artboard as the offline page.
setTextRenderer("system");
const font = path.join(__dirname, "../assets/inter.woff2");
if (!GlobalFonts.registerFromPath(font, "Inter"))
  throw Error("Cannot load the bundled Inter font.");

async function localImage(m) {
  const canvas = createCanvas(1, 1);
  await paintWrap(canvas, m);
  // Some system fonts draw emoji in color, even with a black text fill.
  const ctx = canvas.getContext("2d");
  ctx.resetTransform();
  ctx.filter = "grayscale(100%)";
  ctx.drawImage(canvas, 0, 0);
  return canvas.encode("png");
}

module.exports = { localImage };
