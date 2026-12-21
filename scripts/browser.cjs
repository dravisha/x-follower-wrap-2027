// Shared offline browser launcher for rendering and end-to-end checks.
async function launch() {
  const { chromium } = require("playwright-core");
  const env = { ...process.env };
  delete env.APIFY_TOKEN;
  delete env.X_BEARER_TOKEN;
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, env });
    } catch {
      /* Try the next installed Chromium browser. */
    }
  }
  throw Error(
    "Install Chrome or Edge, or run npx playwright-core install chromium. You can also open index.html directly.",
  );
}

module.exports = { launch };
