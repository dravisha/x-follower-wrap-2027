const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { simple } = require("../focus");
const { build, caption, fullPost } = require("../model");
const creative = require("../examples/creative.json");
const data = analyze([
  "handle,bio,protected\na1,Writer and designer of books,false\na2,Writer and educator,true\na3,Art for artists,false\na4,Product designer,false\na5,,false",
]);

test("chosen groups replace defaults, disclose overlap and use all nonempty bios", () => {
  const m = build(data, { highlights: creative });
  assert.equal(m.focus.total, 3);
  assert.equal(m.focus.overlap, 2);
  assert.deepEqual(
    m.themes.map((t) => t.count),
    [2, 2, 1],
  );
  assert.equal(m.focus.details[1].count, 1);
  assert.equal(m.focus.details[2].count, 1);
  assert.match(caption(m), /Writers · 2 \(50.0%\)/);
  assert.match(fullPost(m), /Educators/);
  assert.equal(m.logos.length, 0);
});

test("custom groups accept exact phrases, ignore substrings and reject missing terms", () => {
  const m = build(data, { highlights: { focus: simple("Product designer, Artist, Writers") } });
  assert.deepEqual(
    m.themes.map((t) => t.count),
    [1, 0, 2],
  );
  assert.throws(() => build(data, { highlights: { focus: simple("one,two,three,four") } }), /three/);
  assert.throws(
    () => build(data, { highlights: { focus: [{ label: "Designers", terms: [] }] } }),
    /phrases/,
  );
});

test("reviewed details count source-backed group members once and keep evidence private", () => {
  const item = { handle: "a1", source: "https://publisher.test/books" };
  const report = (evidence) =>
    build(data, {
      highlights: {
        focus: [
          { label: "Writers", terms: ["writer"], details: [{ label: "Published authors", evidence }] },
        ],
      },
    });
  const m = report([item]);
  assert.equal(m.focus.featured.count, 1);
  assert.doesNotMatch(JSON.stringify(m), /publisher\.test|a1/);
  assert.throws(() => report([item, item]), /distinct/);
  for (const handle of ["a2", "a3", "a6"])
    assert.throws(() => report([{ ...item, handle }]), /distinct/);
});

test("a group without a predefined outcome discovers a frequent non-defining keyword", () => {
  const input = Array.from({ length: 80 }, (_, i) => ({
    name: "Sample " + i,
    bio: (i < 40 ? "writer" : "engineer") + (i < 12 || i >= 75 ? " music" : ""),
  }));
  const m = build(analyze([JSON.stringify(input)]), { highlights: { focus: simple("Writers") } });
  assert.equal(m.focus.featured.label, "Music");
  assert.equal(m.focus.featured.count, 12);
  assert.equal(m.focus.featured.outside, 5);
  assert.equal(m.focus.featured.automatic, true);
  assert.equal(m.focus.featured.base, 40);
});

test("the Founders group excludes office roles for both built-in and supplied terms", () => {
  const input = analyze([
    "name,bio\nOne,Co-Founder’s Office\nTwo,Founders Office\nThree,Founder’s office and co-founder\n" +
      "Four,Founder\nFive,Company owner\nSix,Co-founder",
  ]);
  const count = (focus) => build(input, { highlights: { focus } }).focus.total;
  assert.equal(count(simple("Founders")), 3);
  assert.equal(count([{ label: "Startup leaders", terms: ["founder", "co-founder"] }]), 3);
  assert.equal(count([{ label: "FOUNDERS", terms: ["founder", "founders", "co-founder"] }]), 3);
  assert.equal(count([{ label: "Founders", terms: ["co-founder", "owner"] }]), 3);
  assert.equal(count([{ label: "Office roles", terms: ["founders office", "founder’s office"] }]), 3);
});
