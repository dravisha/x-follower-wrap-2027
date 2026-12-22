// The pinned catalogue is fetched with npm ci. Only a known public domain
// can reach the image resolver. Nothing from an X record is sent to it.
const { fetchBrand, pathPng } = require("./brand-image.cjs");
const { apply } = require("../workplaces");
function provider({ offline = false, fetchLogo = fetchBrand } = {}) {
  const icons = Object.values(require("simple-icons"));
  const paths = new Map(icons.map((i) => [i.slug, i.path]));
  return {
    icons,
    async image({ slug, domain }) {
      if (slug && paths.has(slug)) return pathPng(paths.get(slug));
      return offline || !domain ? null : fetchLogo(domain);
    },
  };
}
async function resolveLogos(m, profiles, highlights, options = {}) {
  const assets = provider(options);
  const missing = await apply(m, profiles, highlights, assets, options.mode);
  if (missing.length) {
    console.warn(
      "Workplace review · " +
        missing.length +
        " unresolved name(s) or missing logos. Check the private shortlist and supply verified domains or aliases in workplaces. No substitute logos were used.",
    );
  }
}
module.exports = { provider, resolveLogos };
