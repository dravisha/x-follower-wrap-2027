// All downloads use synthetic responses. No remote assets or credentials needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { validDomain, pathPng, fetchBrand } = require("../scripts/brand-image.cjs");

function icon(width = 128, height = 128, mime = "image/png") {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(width / 4, height / 4, width / 2, height / 2);
  return canvas.toBuffer(mime);
}

function response(data, mime = "image/png", status = 200) {
  return new Response(data, { status, headers: { "Content-Type": mime } });
}

async function pixels(uri) {
  assert.match(uri, /^data:image\/png;base64,/);
  const img = await loadImage(Buffer.from(uri.split(",")[1], "base64"));
  assert.equal(img.width, 256);
  assert.equal(img.height, 256);
  const canvas = createCanvas(256, 256);
  canvas.getContext("2d").drawImage(img, 0, 0);
  const rgba = canvas.data();
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] || rgba[i + 1] || rgba[i + 2]) assert.fail("Expected black ink only");
  }
  return (x, y) => rgba[(256 * y + x) * 4 + 3];
}

test("paths are rasterized locally in a square and never interpreted as XML", async () => {
  const alpha = await pixels(pathPng("M0 8H24V16H0Z"));
  assert.equal(alpha(128, 128), 255);
  assert.equal(alpha(128, 60), 0);
  assert.equal(alpha(0, 128), 0);
  for (const bad of [
    null,
    "",
    "M2 2",
    "M300 300H400V400Z",
    'M2 2"/>',
    "<svg/>",
    "M0 0 " + "v1".repeat(40000),
  ])
    assert.equal(pathPng(bad), null);
});

test("invalid domains and URLs cannot cause a request", async () => {
  let calls = 0;
  const fetchImpl = () => {
    calls++;
  };
  assert.equal(validDomain("studio-9.co.uk"), true);
  for (const domain of [
    null,
    "",
    "localhost",
    "file://a.b",
    "x.io/foo",
    "https://x.org",
    "x.org?name=a",
    "x.org:123",
    "x.org@other.org",
    "@other.org",
    "127.0.0.1",
    "-a.io",
    "a-.io",
    "a..io",
    "host.local",
    "a".repeat(64) + ".io",
  ]) {
    assert.equal(validDomain(domain), false);
    assert.equal(await fetchBrand(domain, { fetchImpl }), null);
  }
  assert.equal(calls, 0);
});

test("only the domain is sent and one matching provider redirect is permitted", async () => {
  const next = "https://t2.gstatic.com/faviconV2?url=http://publisher.org&size=128";
  const calls = [];
  const uri = await fetchBrand("publisher.org", {
    fetchImpl: async (url, options) => {
      calls.push([url, options]);
      return calls.length === 1 ? Response.redirect(next, 301) : response(icon(128, 64));
    },
  });
  assert.deepEqual(
    calls.map(([url]) => url),
    ["https://www.google.com/s2/favicons?domain=publisher.org&sz=128", next],
  );
  for (const [, opts] of calls) {
    assert.equal(opts.redirect, "manual");
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.referrerPolicy, "no-referrer");
    assert.equal(opts.signal, calls[0][1].signal);
  }
  const alpha = await pixels(uri);
  assert.equal(alpha(20, 128), 255);
  assert.equal(alpha(128, 128), 0);
  assert.equal(alpha(20, 30), 0);
  const jpeg = await fetchBrand("publisher.org", {
    fetchImpl: async () => response(icon(64, 64, "image/jpeg"), "image/jpeg"),
  });
  await pixels(jpeg);
});

test("different hosts, extra hops and unrelated domains are rejected", async () => {
  for (const location of [
    "https://other.org/logo",
    "https://t0.gstatic.com.other.org/faviconV2?url=http://publisher.org",
    "https://t1.gstatic.com/faviconV2?url=http://other.org",
    "https://t1.gstatic.com/foo?url=http://publisher.org",
    "http://t1.gstatic.com/faviconV2?url=http://publisher.org",
    "https://t1.gstatic.com/faviconV2?url=http://publisher.org",
  ]) {
    let calls = 0;
    const result = await fetchBrand("publisher.org", {
      fetchImpl: async () => {
        calls++;
        return Response.redirect(location);
      },
    });
    assert.equal(result, null);
    assert.equal(
      calls,
      location === "https://t1.gstatic.com/faviconV2?url=http://publisher.org" ? 2 : 1,
    );
  }
});

test("unavailable, oversized, unsupported, blank and generic icons are omitted", async () => {
  const huge = icon();
  huge.writeUInt32BE(2 ** 30, 16);
  for (const value of [
    response(icon(), "image/png", 404),
    response(icon(16, 16)),
    response(huge),
    response(Buffer.alloc(300000)),
    response(icon(), "text/html"),
    response("broken PNG"),
    response("<svg/>", "image/svg+xml"),
    response(createCanvas(64, 64).toBuffer("image/png")),
    null,
  ]) {
    const result = await fetchBrand("publisher.org", {
      fetchImpl: async () => {
        if (!value) throw Error("Offline");
        return value;
      },
    });
    assert.equal(result, null);
  }
});

test("the official Sarvam mark uses only path data from a fixed endpoint", async () => {
  const body =
    '<svg viewBox="0 0 86 85"><g><path d="M0 0H20V85H0Z"/><path d="M60 0H86V85H60Z"/></g><defs><path d="M0 0H86V85H0Z"/></defs></svg>';
  const calls = [];
  const get = (svg) =>
    fetchBrand("sarvam.ai", {
      fetchImpl: async (url) => {
        calls.push(url);
        return response(svg, "image/svg+xml; charset=UTF-8");
      },
    });
  const alpha = await pixels(await get(body));
  assert.equal(alpha(30, 128), 255);
  assert.equal(alpha(128, 128), 0);
  assert.equal(alpha(230, 128), 255);
  assert.equal(await get(body.replace("<g>", '<g><image href="https://other.org"/>')), null);
  assert.deepEqual(
    calls,
    Array(2).fill("https://assets.sarvam.ai/assets/brand/logos/sarvam-logo-black.svg"),
  );
});
