const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { inspect } = require("../choice");
const { simple, summarize } = require("../focus");

const sample = (...bios) =>
  analyze([JSON.stringify(bios.map((bio, i) => ({ handle: "private_" + i, bio })))]);
const labels = (groups) => groups.map((g) => g.label);

test("preview ranks the chosen groups and asks before swapping in a larger role", () => {
  const data = sample(
    "founder",
    "founder",
    "engineer",
    "engineer",
    "swe",
    "sde",
    "writer",
    "author",
    "writer",
    "PhD candidate",
    "",
  );
  const focus = simple("Founders, Engineers, Students");
  const choice = inspect(data, focus);
  assert.equal(choice.required, true);
  assert.equal(choice.different, true);
  assert.deepEqual(labels(choice.selected), ["Engineers", "Founders", "Students"]);
  assert.deepEqual(labels(choice.top), ["Engineers", "Writers", "Founders"]);
  assert.deepEqual(labels(focus), ["Founders", "Engineers", "Students"]);
  assert.match(choice.reason, /Writers .*30.0%.*Students .*10.0%/);
  for (const [options, preview] of [
    [focus, choice.selected],
    [choice.topFocus, choice.top],
  ]) {
    const rendered = summarize(data.profiles, options).sections;
    assert.deepEqual(
      rendered.map(({ label, count, definition }) => ({ label, count, definition })),
      preview,
    );
  }
});

test("ties favor the user, and overlapping roles cannot stand in for different audiences", () => {
  const choice = inspect(
    sample("writer", "artist", "engineer", "teacher"),
    simple("Artists, Writers"),
  );
  assert.equal(choice.required, false);
  assert.equal(choice.reason, "");
  assert.deepEqual(choice.selected, choice.top);
  const same = inspect(sample("writer and journalist", "author and journalist", "artist"), [
    { label: "Journalists", terms: ["journalist"] },
    { label: "Artists", terms: ["artist"] },
  ]);
  assert.equal(same.different, false);
  assert.deepEqual(labels(same.top), ["Journalists", "Artists"]);
  const aliases = inspect(sample("SWE", "SDE", "engineer", "artist"), simple("SWE"));
  assert.equal(aliases.required, false);
  assert.deepEqual(labels(aliases.top), ["SWE"]);
});

test("a narrower student definition requires review even when the lineup stays the same", () => {
  const data = sample("student", "machine learning", "exploring", "student of life");
  for (const groups of [
    simple("Learners"),
    [{ label: "Learners", terms: ["learning", "exploring"] }],
  ]) {
    const choice = inspect(data, groups);
    assert.equal(choice.narrowedStudents, true);
    assert.equal(choice.required, true);
    assert.equal(choice.different, false);
    assert.equal(choice.selected[0].label, "Students");
    assert.equal(choice.selected[0].count, 1);
    assert.match(choice.reason, /student.*exploring/i);
  }
  assert.equal(inspect(data, simple("Students")).required, false);
});

test("the alternative retains only matching research and keeps evidence out of previews", () => {
  const data = sample("novelist", "novelist", "engineer", "engineer", "engineer", "musician");
  const details = [
    {
      label: "Prize winners",
      evidence: [{ handle: "private_0", source: "https://books.test/prize" }],
    },
  ];
  const groups = [
    { label: "Musicians", terms: ["musician"], details: [{ label: "Tours", terms: ["tour"] }] },
    { label: "Novelists", terms: ["novelist"], details },
  ];
  const choice = inspect(data, groups);
  assert.deepEqual(labels(choice.top), ["Engineers", "Novelists"]);
  assert.equal(choice.topFocus[0].details, undefined);
  assert.deepEqual(choice.topFocus[1], groups[1]);
  assert.equal(summarize(data.profiles, choice.topFocus).details[0].count, 1);
  assert.doesNotMatch(
    JSON.stringify(choice),
    /private_|books\.test|Tours|Prize winners|evidence|rows/,
  );
});

test("no selection offers up to three observed roles without turning themes into roles", () => {
  const data = sample("AI", "AI", "AI", "writer", "writer", "educator", "artist", "engineer");
  const choice = inspect(data);
  assert.equal(choice.required, false);
  assert.equal(choice.different, false);
  assert.deepEqual(choice.selected, []);
  assert.equal(choice.top.length, 3);
  assert.equal(choice.top[0].label, "Writers");
  assert.deepEqual(labels(inspect(sample("machine learning", "exploring")).top), []);
  assert.throws(() => inspect(sample("")), /No bios/);
});

test("strictly larger groups still trigger a choice when percentages round to a tie", () => {
  const data = sample("artist", "engineer", "engineer", ...Array(1997).fill("coffee"));
  const choice = inspect(data, simple("Artists"));
  assert.equal(choice.required, true);
  assert.match(choice.reason, /2 total.*1 total/);
});
