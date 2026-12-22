// Run with node tests/browser-logos.cjs. All HTTP(S) requests are intercepted.
const test = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { launch } = require("../scripts/browser.cjs");
const base = "https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/";
const official = "https://assets.sarvam.ai/assets/brand/logos/sarvam-logo-black.svg";
const good =
  '<svg viewBox="0 0 24 24"><title>Fictional</title><path fill="red" d="M0 0H24V24H0Z"/></svg>';
const twoPaths =
  '<svg viewBox="0 0 86 85"><g clip-path="url(#local)"><path d="M0 0H28V85H0Z"/><path d="M58 0H86V85H58Z"/></g><defs><clipPath id="local"><path d="M0 0H86V85H0Z"/></clipPath></defs></svg>';

test("browser logo lookup stays offline by default and returns only rasterized public marks", async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  let catalog = JSON.stringify([
    { slug: "lamp_2", title: "Lamp", source: "https://unused.invalid" },
    { slug: "../hidden", title: "Bad" },
    { slug: "bad", title: "<img>" },
  ]);
  let icon = good;
  await page.route(/^https?:/, async (route) => {
    const req = route.request();
    const url = req.url();
    requests.push({ url, headers: req.headers(), body: req.postData() });
    if (!catalog) return route.abort();
    const response = {
      headers: { "Access-Control-Allow-Origin": "*" },
      contentType: "image/svg+xml",
    };
    if (url === base + "data/simple-icons.json")
      return route.fulfill({ ...response, contentType: "application/json", body: catalog });
    if (url === base + "icons/lamp_2.svg") return route.fulfill({ ...response, body: icon });
    if (url === official) return route.fulfill({ ...response, body: twoPaths });
    return route.abort();
  });
  await page.goto(pathToFileURL(require.resolve("../index.html")).href);
  const option = page.getByRole("checkbox", { name: /additional company logos/i });
  await page.locator("details:has(#fetch-logos) summary").click();
  assert.equal(await option.isChecked(), false);
  assert.deepEqual(await page.evaluate(async () => (await WrapBrowserLogos.load()).icons), []);
  assert.equal(requests.length, 0);
  await option.check();
  const marks = await page.evaluate(async () => {
    const lib = (window.loadedIcons = await WrapBrowserLogos.load());
    async function pixelCheck(ref) {
      const img = new Image();
      img.src = await lib.image(ref);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      return [
        img.src.startsWith("data:image/png;base64,"),
        c.width,
        c.height,
        rgba.every((v, i) => i % 4 === 3 || v === 0),
        rgba[3],
        rgba[(128 * c.width + 16) * 4 + 3],
        rgba[(128 * c.width + 128) * 4 + 3],
      ];
    }
    return [
      lib.icons,
      await pixelCheck({ slug: "lamp_2" }),
      await pixelCheck({ domain: "sarvam.ai" }),
      await lib.image({ slug: "../hidden" }),
      await lib.image({ slug: "other" }),
      await lib.image({ domain: "other.invalid" }),
    ];
  });
  assert.deepEqual(marks, [
    [{ title: "Lamp", slug: "lamp_2" }],
    [true, 256, 256, true, 0, 255, 255],
    [true, 256, 256, true, 0, 255, 0],
    null,
    null,
    null,
  ]);
  assert.deepEqual(
    requests.map((r) => r.url),
    [base + "data/simple-icons.json", base + "icons/lamp_2.svg", official],
  );
  const names = await page.evaluate(async () => {
    const m = {};
    await WrapWorkplaces.apply(
      m,
      [
        { handle: "fictional_a", bio: "Designer at Lamp. See https://secret.invalid" },
        { handle: "fictional_b", bio: "Engineer at Lamp" },
        { handle: "fictional_c", bio: "SWE @SarvamAI" },
      ],
      {},
      loadedIcons,
    );
    return m.logos.map(({ label, count }) => [label, count]);
  });
  assert.deepEqual(names, [
    ["Lamp", 2],
    ["Sarvam AI", 1],
  ]);
  assert.deepEqual(
    requests
      .slice(3)
      .map((r) => r.url)
      .sort(),
    [base + "icons/lamp_2.svg", official].sort(),
  );
  for (const r of requests) {
    assert.equal(r.headers.referer, undefined);
    assert.equal(r.headers.cookie, undefined);
    assert.equal(r.body, null);
  }
  await page.locator("#files").setInputFiles({
    name: "example.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "handle,bio\nprivate_a,Engineer at Lamp\nprivate_b,Developer at Lamp\nprivate_c,Designer at Sarvam AI\nprivate_d,Former engineer at Apple\n",
    ),
  });
  await page.locator('button[type="submit"]').click();
  await page.waitForSelector("#approve", { timeout: 5000 });
  const draft = await page.locator(".copy").innerText();
  assert.match(draft, /Where my followers work[\s\S]+Lamp[\s\S]+Sarvam AI/);
  assert.doesNotMatch(draft, /private_|Apple|No repeated keywords/);
  await page.locator("#approve").click();
  await page.waitForSelector("#image:enabled", { timeout: 5000 });
  assert.equal(await page.locator("#wrap-report .brand img").count(), 2);
  assert.match(await page.locator("#poster").getAttribute("aria-label"), /Lamp[\s\S]+Sarvam AI/);
  assert.ok(requests.every((r) => !r.url.includes("private_") && r.body === null));
  for (icon of [
    good.replace("<title>", '<image href="https://bogus.invalid"/><title>'),
    good.replace("<path", '<path onload="bad()"'),
    good.replace("M0", "M1e99"),
    good.replace("24 24", "25 25"),
    good + " ".repeat(65536),
  ])
    assert.equal(await page.evaluate(() => loadedIcons.image({ slug: "lamp_2" })), null);
  catalog = null;
  assert.deepEqual(await page.evaluate(async () => (await WrapBrowserLogos.load()).icons), []);
  assert.equal(await page.evaluate(() => loadedIcons.image({ slug: "lamp_2" })), null);
  await option.uncheck();
  const count = requests.length;
  assert.equal(await page.evaluate(() => loadedIcons.image({ domain: "sarvam.ai" })), null);
  assert.equal(requests.length, count);
});
