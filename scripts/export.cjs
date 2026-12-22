const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { launch } = require("./browser.cjs");

async function local(m) {
  const { localImage } = require("./local-image.cjs");
  const { localReport } = require("./local-report.cjs");
  return { img: await localImage(m), pdf: await localReport(m) };
}

async function render(m, renderer) {
  if (renderer === "local") return local(m);
  let browser, page;
  try {
    browser = await launch();
    page = await browser.newPage();
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
    if (renderer === "browser") throw error;
    console.warn("Browser unavailable. Rendering PNG and PDF locally without a browser.");
    return local(m);
  }
  // Only startup failures are recoverable. Surface any artwork or layout errors.
  let img, pdf;
  try {
    await page.route(/^https?:/, (route) => route.abort());
    const home = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
    await page.goto(home);
    img = await page.evaluate(async (model) => {
      const canvas = document.createElement("canvas");
      await paintWrap(canvas, model);
      return canvas.toDataURL("image/png").split(",")[1];
    }, m);
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async (model) => {
      document.title = model.demo ? "X Follower Wrap | Fictional demo" : "X Follower Wrap";
      WrapReport.render(model);
      await Promise.all(
        [...document.querySelectorAll("#wrap-report img")].map((img) => img.decode()),
      );
      await document.fonts.ready;
      WrapReport.checkLayout();
    }, m);
    pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  } finally {
    await browser.close();
  }
  return { img: Buffer.from(img, "base64"), pdf };
}

module.exports = { render };
