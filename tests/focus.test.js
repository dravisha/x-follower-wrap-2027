const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { simple, members, summarize } = require("../focus");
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
    m.themes.map((t) => [t.label, t.count]),
    [
      ["Writers", 2],
      ["Product designer", 1],
      ["Artist", 0],
    ],
  );
  assert.throws(
    () => build(data, { highlights: { focus: simple("one,two,three,four") } }),
    /three/,
  );
  assert.throws(
    () => build(data, { highlights: { focus: [{ label: "Designers", terms: [] }] } }),
    /phrases/,
  );
});

test("share order is stable for ties and keeps definitions and research with each group", () => {
  const focus = simple("Educators, Designers, Writers");
  for (const g of focus) g.details = [{ label: g.label + " books", terms: ["books"] }];
  const result = summarize(data.profiles, focus);
  assert.deepEqual(
    result.sections.map((s) => s.label),
    ["Designers", "Writers", "Educators"],
  );
  assert.deepEqual(
    result.details.map((d) => [d.group, d.label, d.base, d.count]),
    [
      ["Designers", "Designers books", 2, 1],
      ["Writers", "Writers books", 2, 1],
      ["Educators", "Educators books", 1, 0],
    ],
  );
  assert.equal(result.sections[0].definition, "designer, UX, UI");
  assert.equal(result.narrowedStudents, false);
  assert.deepEqual(
    members(data.profiles, focus).map((g) => g.label),
    focus.map((g) => g.label),
  );
});

test("legacy Learners requests recompute explicit student matches for the shortlist and report", () => {
  const profiles = [
    "AI student",
    "PhD candidate",
    "Undergraduate",
    "Doctoral candidate and student of life",
    "lifelong learner",
    "exploring",
    "machine learning",
    "student of life",
    "lifelong student",
    "student loan advice",
    "tools for students",
    "https://invalid.example/student @student",
  ].map((bio) => ({ bio }));
  for (const focus of [
    simple("Learners"),
    [{ label: "Learners", terms: ["learning", "exploring", "student"] }],
  ]) {
    const selected = members(profiles, focus);
    assert.deepEqual(
      selected[0].rows.map(({ p }) => p),
      profiles.slice(0, 4),
    );
    const result = summarize(profiles, focus);
    assert.equal(result.narrowedStudents, true);
    assert.equal(result.sections[0].label, "Students");
    assert.equal(result.sections[0].definition, "student, undergrad, PhD candidate");
    assert.equal(result.total, 4);
  }
  assert.throws(() => summarize(profiles, simple("Learners, Students")), /distinct/);
  assert.throws(
    () => summarize(profiles, [{ label: "Learners", terms: ["learning Python"] }]),
    /specific label/,
  );
  assert.equal(summarize([{ bio: "learning Python" }], simple("Learning Python")).total, 1);
});

test("automatic comparisons ignore filler and role echoes and count exact outside keywords once", () => {
  const profiles = Array.from({ length: 100 }, (_, i) => ({
    bio:
      i < 50
        ? "founder founding exploring learning" + (i < 15 ? " art" : "")
        : i < 60
          ? "engineer art art"
          : i === 60
            ? "engineer @art artistic"
            : "engineer",
  }));
  const result = summarize(profiles, simple("Students, Founders, Engineers"));
  assert.deepEqual(result.sections[0].words, [{ label: "Art", count: 15, outside: 10 }]);
  assert.equal(result.featured.label, "Art");
  assert.equal(result.featured.group, "Founders");
  assert.equal(result.featured.outside, 10);
});

test("reviewed details count source-backed group members once and keep evidence private", () => {
  const item = { handle: "a1", source: "https://publisher.test/books" };
  const report = (evidence) =>
    build(data, {
      highlights: {
        focus: [
          {
            label: "Writers",
            terms: ["writer"],
            details: [{ label: "Published authors", evidence }],
          },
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
  assert.equal(
    count([{ label: "Office roles", terms: ["founders office", "founder’s office"] }]),
    3,
  );
});
