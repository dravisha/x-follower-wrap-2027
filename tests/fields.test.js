const test = require("node:test");
const assert = require("node:assert/strict");
const { breakdown } = require("../fields");

const rows = (bio, n = 1) => Array.from({ length: n }, () => ({ bio }));

test("fields partition classified bios, merge related roles and count distinct fields once", () => {
  const input = [
    ...rows("Software engineer, developer and programmer"),
    ...rows("Artist and photographer"),
    ...rows("Research scientist and writer and actor"),
    ...rows("Actor"),
    ...rows("Research fellow"),
    ...rows("Cofounder"),
    ...rows("Singer"),
    ...rows("Author"),
    ...rows("Love sports and movies"),
    ...rows(" "),
  ];
  const result = breakdown(input);
  assert.equal(result.total, 8);
  assert.equal(result.unknown, 1);
  assert.equal(result.diverse, false);
  assert.deepEqual(result.slices, [
    { label: "Other", count: 3 },
    { label: "Engineering", count: 1 },
    { label: "Founders", count: 1 },
    { label: "Writing", count: 1 },
    { label: "Research", count: 1 },
    { label: "Multiple fields", count: 1 },
  ]);
});

test("interests, vague learning language and links are not individual roles", () => {
  const unknown = [
    "Founder’s office",
    "Tools for teachers",
    "VCs and founders",
    "Student of life",
    "Machine learning",
    "Exploring AI",
    "UX, UI and engineering",
    "https://test.invalid/actor @engineer",
  ];
  const result = breakdown([...unknown.map((bio) => ({ bio })), { bio: "PhD candidate" }]);
  assert.deepEqual(result.slices, [{ label: "Students", count: 1 }]);
  assert.equal(result.unknown, unknown.length);
  assert.deepEqual(breakdown([]), { slices: [], total: 0, unknown: 0, diverse: false });
});

test("the pie needs substantial coverage across at least four real fields", () => {
  const four = (n) => ["actor", "educator", "singer", "investor"].flatMap((role) => rows(role, n));
  const sample = [...four(15), ...rows("astronomy", 240)];
  const valid = breakdown(sample);
  assert.equal(valid.diverse, true);
  assert.equal(valid.total, 60);
  assert.equal(valid.unknown, 240);
  assert.equal(
    valid.slices.reduce((n, s) => n + s.count, 0),
    valid.total,
  );
  assert.equal(breakdown(four(14)).diverse, false);
  assert.equal(breakdown([...sample, ...rows("music fan")]).diverse, false);
  assert.equal(breakdown([...four(5), ...rows("investor", 60)]).diverse, false);
  assert.equal(breakdown([...four(20).slice(20), ...rows("actor and singer", 20)]).diverse, false);
});
