// Only the public company domain leaves the machine. No URLs, XML, canvas
// commands or downloaded bytes are forwarded to a report or a browser.
const { createCanvas, loadImage, Path2D } = require("@napi-rs/canvas");

const sarvam = "https://assets.sarvam.ai/assets/brand/logos/sarvam-logo-black.svg";
const size = 256;
const maxBytes = 256 * 1024;

function validDomain(domain) {
  return (
    typeof domain === "string" &&
    domain.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) &&
    !/\.(?:local|internal|invalid|test|localhost|onion|example|home|arpa)$/.test(domain)
  );
}

// Fit the complete mark on a transparent square. Keep artwork in proportion.
function square(width, height, paint) {
  const out = createCanvas(size, size);
  const ctx = out.getContext("2d");
  const scale = (size - 16) / Math.max(width, height);
  ctx.translate((size - width * scale) / 2, (size - height * scale) / 2);
  ctx.scale(scale, scale);
  paint(ctx);
  if (!out.data().some((channel, i) => i % 4 === 3 && channel > 8)) return null;
  return out.toDataURL("image/png");
}

function vector(paths, width, height) {
  return square(width, height, (ctx) => {
    for (const [d, rule] of paths) {
      if (
        typeof d !== "string" ||
        d.length > 65536 ||
        !/^[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.,+\s-]+$/.test(d)
      )
        throw Error("Expected logo path data.");
      const path = new Path2D(d);
      const bounds = path.computeTightBounds();
      if (
        !bounds.every((n) => Math.abs(n) < 8192) ||
        bounds[0] >= bounds[2] ||
        bounds[1] >= bounds[3]
      )
        throw Error("Invalid logo bounds.");
      ctx.fill(path, rule);
    }
  });
}

// Simple Icons provides a single path on a 24 × 24 viewBox.
function pathPng(path) {
  try {
    return vector([[path, "nonzero"]], 24, 24);
  } catch {
    return null;
  }
}

// Read just the two black paths in Sarvam's official logomark. The clipping
// rectangle in <defs> is not part of the artwork. Never load an SVG document.
function sarvamPng(bytes) {
  const svg = bytes.toString("utf8");
  if (
    !/^<svg [^>]*viewBox="0 0 86 85"/.test(svg) ||
    /<(?!\/?(?:svg|g|path|defs|clipPath)\b)/i.test(svg)
  )
    return null;
  const paths = [...svg.split("<defs>")[0].matchAll(/<path\s+([^>]+)>/g)].map(([, attrs]) => [
    attrs.match(/\bd="([^"]+)"/)?.[1],
    attrs.includes('fill-rule="evenodd"') ? "evenodd" : "nonzero",
  ]);
  return paths.length === 2 ? vector(paths, 86, 85) : null;
}

function dimensions(bytes, mime) {
  if (
    mime === "image/png" &&
    bytes.subarray(0, 16).toString("hex") === "89504e470d0a1a0a0000000d49484452"
  )
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (mime !== "image/jpeg" || bytes.readUInt16BE(0) !== 0xffd8) return [];
  // Read the JPEG frame header before allowing the decoder to allocate memory.
  for (let i = 2; i < bytes.length && bytes[i] === 0xff; ) {
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    const len = bytes.readUInt16BE(i);
    if (len < 2 || i + len > bytes.length || marker === 0xda) return [];
    if (marker >= 0xc0 && marker <= 0xc2 && len >= 8)
      return [bytes.readUInt16BE(i + 5), bytes.readUInt16BE(i + 3)];
    i += len;
  }
  return [];
}

async function iconPng(bytes, mime) {
  const [w, h] = dimensions(bytes, mime);
  // This also excludes the 16px generic globe served for unknown hosts.
  if (!w || !h || Math.min(w, h) < 32 || Math.max(w, h) > 512) return null;
  const image = await loadImage(bytes);
  if (image.width !== w || image.height !== h) return null;
  const icon = createCanvas(w, h);
  const ctx = icon.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h);
  const data = pixels.data;
  let darkest = 255,
    lightest = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = (54 * data[i] + 183 * data[i + 1] + 19 * data[i + 2]) >> 8;
    data[i] = gray;
    if (data[i + 3] > 128) {
      darkest = Math.min(darkest, gray);
      lightest = Math.max(lightest, gray);
    }
  }
  // Single-color transparent marks can be white. Preserve their silhouette.
  const silhouette = lightest - darkest < 20;
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!silhouette) data[i + 3] *= Math.min(1, (255 - data[i]) / (255 - darkest));
    data[i] = data[i + 1] = data[i + 2] = 0;
    ink += data[i + 3];
  }
  const coverage = ink / (w * h * 255);
  if (coverage < 0.005 || coverage > 0.97) return null;
  ctx.putImageData(pixels, 0, 0);
  return square(w, h, (out) => out.drawImage(icon, 0, 0));
}

async function readBody(response) {
  if (Number(response.headers.get("content-length")) > maxBytes) throw Error("Oversized logo.");
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > maxBytes) throw Error("Oversized logo.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function fetchBrand(domain, { fetchImpl = globalThis.fetch } = {}) {
  if (!validDomain(domain)) return null;
  const official = domain === "sarvam.ai";
  const url = official ? sarvam : "https://www.google.com/s2/favicons?domain=" + domain + "&sz=128";
  const options = {
    signal: AbortSignal.timeout(5000),
    redirect: "manual",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  };
  let response;
  try {
    response = await fetchImpl(url, options);
    if (!official && [301, 302, 303, 307, 308].includes(response.status)) {
      const target = response.headers.get("location");
      if (!/^https:\/\/t[0-3]\.gstatic\.com\/faviconV2\?/.test(target)) return null;
      const ref = new URL(target).searchParams.get("url");
      if (ref !== "http://" + domain && ref !== "https://" + domain) return null;
      await response.body?.cancel();
      response = await fetchImpl(target, options);
    }
    if (response.status !== 200) return null;
    const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (official ? mime !== "image/svg+xml" : !["image/png", "image/jpeg"].includes(mime))
      return null;
    const bytes = await readBody(response);
    return official ? sarvamPng(bytes) : await iconPng(bytes, mime);
  } catch {
    return null;
  } finally {
    if (response?.body && !response.bodyUsed) await response.body.cancel().catch(() => {});
  }
}

module.exports = { validDomain, fetchBrand, pathPng };
