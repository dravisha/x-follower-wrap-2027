// Optional browser-only source. Never turn user-supplied domains, handles,
// company names or bios into URLs. The defaults and bundled marks stay offline.
(function () {
  "use strict";
  const base = "https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/";
  const sarvam = "https://assets.sarvam.ai/assets/brand/logos/sarvam-logo-black.svg";
  const enabled = () => document.getElementById("fetch-logos")?.checked;

  async function read(url, limit) {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.status !== 200 || !response.body) throw Error("Unavailable logo source.");
    const reader = response.body.getReader(),
      decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    try {
      if (Number(response.headers.get("content-length")) > limit)
        throw Error("Oversize logo source.");
      while (true) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        limit -= value.byteLength;
        if (limit < 0) throw Error("Oversize logo source.");
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  function raster(svg, official) {
    // Treat the response as text, never as a document or an image. Read only
    // path geometry and the fill rule. Sarvam's <defs> contains a clip rectangle.
    const [w, h] = official ? [86, 85] : [24, 24];
    if (
      !/^<svg\s[^>]*>/i.exec(svg.trimStart())?.[0].includes('viewBox="0 0 ' + w + " " + h + '"') ||
      /<(?!\/?(?:svg|title|g|path|defs|clipPath)\b)|\b(?:href|style|on\w+)\s*=|url\((?!#)/i.test(
        svg,
      )
    )
      return null;
    const paths = [...svg.split("<defs>")[0].matchAll(/<path\s+([^>]+)>/g)];
    if (paths.length !== (official ? 2 : 1)) return null;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d"),
      scale = 240 / Math.max(w, h);
    ctx.translate((256 - w * scale) / 2, (256 - h * scale) / 2);
    ctx.scale(scale, scale);
    for (const [, attrs] of paths) {
      const d = attrs.match(/(?:^|\s)d="([^"]+)"/)?.[1];
      if (!d || d.length > 65536 || !/^[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.,+\s-]+$/.test(d))
        return null;
      // A nearly straight arc in the pinned set has radius 125,707.
      // Cap extreme values and overflowing exponents before parsing.
      for (const [n] of d.matchAll(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi))
        if (Math.abs(Number(n)) > 131072) return null;
      ctx.fill(new Path2D(d), attrs.includes('fill-rule="evenodd"') ? "evenodd" : "nonzero");
    }
    const pixels = ctx.getImageData(0, 0, 256, 256).data;
    if (!pixels.some((value, i) => i % 4 === 3 && value > 0)) return null;
    return canvas.toDataURL("image/png");
  }

  async function load() {
    let icons = [];
    if (enabled()) {
      try {
        const rows = JSON.parse(await read(base + "data/simple-icons.json", 1024 * 1024));
        if (Array.isArray(rows) && rows.length <= 5000)
          icons = rows
            .filter(
              (r) =>
                typeof r?.title === "string" &&
                r.title.length <= 64 &&
                r.title.trim() &&
                !/[<>@\u0000-\u001f]/.test(r.title) &&
                typeof r.slug === "string" &&
                /^[a-z0-9_]{1,64}$/.test(r.slug),
            )
            .map(({ title, slug }) => ({ title, slug }));
      } catch {
        // No connection or invalid metadata. Keep the local fallback.
      }
    }
    const slugs = new Set(icons.map((i) => i.slug));
    async function image({ slug, domain } = {}) {
      if (!enabled()) return null;
      const url = slugs.has(slug)
        ? base + "icons/" + slug + ".svg"
        : domain === "sarvam.ai"
          ? sarvam
          : null;
      if (!url) return null;
      try {
        return raster(await read(url, 64 * 1024), url === sarvam);
      } catch {
        return null;
      }
    }
    return { icons, image };
  }

  globalThis.WrapBrowserLogos = { load };
})();
