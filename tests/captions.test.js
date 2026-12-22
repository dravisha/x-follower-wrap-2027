const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { build, caption, fullPost } = require("../model");
const { data, highlights } = require("../examples/demo");
const creative = require("../examples/creative.json");

const draft = (rows, opts = {}) => build(analyze([JSON.stringify(rows)]), opts);
const weight = (s) => [...s].reduce((sum, ch) => sum + (ch.codePointAt(0) < 128 ? 1 : 2), 0);

test("generic copy compares actual keyword counts without inventing a winner in a tie", () => {
  const base = analyze([data]);
  const text = caption(build(base));
  assert.match(text, /“building” appeared in 8 of the 42/);
  assert.match(text, /more than “engineer” \(6\) or “founder” \(5\)/);
  assert.match(text, /2 bios matched both the engineering and investing themes/);
  const equal = caption(
    draft([
      { name: "One", bio: "AI tech" },
      { name: "Two", bio: "AI tech" },
    ]),
  );
  assert.match(equal, /each appeared in 2/);
  assert.doesNotMatch(equal, /more than|most common/);
  const sparse = caption(draft([{ name: "One", bio: "Gardens" }]));
  assert.match(sparse, /1 word\./);
});

test("selected groups and their subgroups use different denominators", () => {
  const m = draft(
    [
      { name: "One", bio: "Product designer" },
      { name: "Two", bio: "UX designer" },
      { name: "Three", bio: "Artist" },
      { name: "Four", bio: "" },
    ],
    { highlights: creative },
  );
  const short = caption(m);
  assert.match(short, /Designers · 2 \(66.7%\)/);
  assert.doesNotMatch(short, /also matched|No bio matched/);
  assert.equal(m.focus.details.find((d) => d.label === "Product").base, 2);
  assert.equal(m.focus.details.find((d) => d.label === "Product").count, 1);
  assert.equal(m.insights.length, 0);
  assert.doesNotMatch(short, /are designers|work as/);
  for (const group of creative.focus) {
    assert.ok(short.includes(group.label));
    for (const detail of group.details)
      assert.ok(m.focus.details.some((d) => d.label === detail.label));
  }
});

test("large multilingual group labels fit without splitting a line or dropping a group", () => {
  const focus = ["甲", "乙", "丙"].map((s) => ({
    label: s.repeat(24),
    terms: ["writer"],
    details: [{ label: "丁".repeat(26), terms: ["writer"] }],
  }));
  const text = caption(build(analyze([data]), { demo: true, highlights: { focus } }));
  assert.ok(weight(text) <= 280);
  for (const group of focus) assert.ok(text.includes(group.label));
  assert.ok(text.startsWith("Fictional demo"));
});

test("demo separates company funding and assets, keeps evidence private and identifies teams", () => {
  const m = build(analyze([data]), { demo: true, highlights });
  for (const text of [caption(m), fullPost(m)]) {
    assert.ok(text.startsWith("Fictional demo"));
    assert.match(text, /raised \$1.8B/);
    assert.match(text, /\$6.4B/);
    assert.doesNotMatch(text, /demo_|https|Example fund|What should|What else/);
  }
  const long = fullPost(m);
  assert.ok(weight(caption(m)) <= 280);
  assert.match(long, /assets under management/);
  for (const item of [...m.founders, ...m.logos]) assert.ok(long.includes(item.label));
  const automatic = fullPost(build(analyze([data])));
  assert.match(automatic, /bios also mention/);
  assert.doesNotMatch(automatic, /roles at|work at|raised|assets under management/);
});

test("an outside comparison uses the remaining bios rather than all profiles", () => {
  const focus = [
    { label: "Writers", terms: ["writer"], details: [{ label: "Art mentions", terms: ["art"] }] },
    { label: "Designers", terms: ["designer"] },
  ];
  const rows = Array.from({ length: 90 }, (_, n) => ({
    name: "Sample " + n,
    bio:
      (n < 30 ? "writer" : n < 61 ? "designer" : "teacher") +
      (n < 18 || (n >= 45 && n < 48) ? " art" : ""),
  }));
  const m = draft(rows, { highlights: { focus } });
  for (const text of [caption(m), fullPost(m)]) {
    assert.doesNotMatch(text, /single bio separated/);
    assert.match(
      text,
      /60.0% of bios in the Writers group matched “Art”, compared with 5.0% of the rest/,
    );
  }
  assert.ok(weight(caption(m)) <= 280);
});

test("copy describes category and synonym matches without claiming literal mentions", () => {
  const generic = draft([
    { name: "A", bio: "growth pm" },
    { name: "B", bio: "growth pm" },
  ]);
  for (const text of [caption(generic), fullPost(generic)]) {
    assert.match(text, /matched both the product and marketing themes/);
    assert.doesNotMatch(text, /mention both product and marketing/);
  }
  const rows = Array.from({ length: 90 }, (_, i) => ({
    name: "Sample " + i,
    bio: i < 36 ? "novelist books" : "teacher",
  }));
  const focus = [
    { label: "Writers", terms: ["novelist"], details: [{ label: "Publishing", terms: ["books"] }] },
  ];
  const custom = draft(rows, { highlights: { focus } });
  assert.match(caption(custom), /Writers · 40.0%/);
  for (const text of [caption(custom), fullPost(custom)]) {
    assert.doesNotMatch(text, /mention(?:ed|ing) writers/i);
    assert.match(text, /matched “Publishing”/);
  }
});

test("investor-only posts preserve the checked title, amount and scope", () => {
  const investor = { ...highlights.investors[0], role: "managing director" };
  const m = build(analyze([data]), { demo: true, highlights: { investors: [investor] } });
  for (const post of [caption(m), fullPost(m)]) {
    assert.match(post, /^Fictional demo\n\nA managing director at a VC firm/);
    assert.equal(post.split("$3.5B").length, 2);
  }
  assert.match(fullPost(m), /assets under management/);
});

test("tiny audiences never pad the posts with empty percentage rows", () => {
  const m = draft([{ name: "One", bio: "Writer" }], { highlights: creative });
  for (const post of [caption(m), fullPost(m)]) {
    assert.match(post, /Writers/);
    assert.doesNotMatch(post, /\b0\.0%|1 bios/);
  }
});
