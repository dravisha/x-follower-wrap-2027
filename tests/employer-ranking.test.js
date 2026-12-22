const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { analyze } = require("../analysis");
const { ranked, discover, reviewed } = require("../employers");

function profiles(...bios) {
  return analyze([JSON.stringify(bios.map((bio, i) => ({ handle: "fictional_" + i, bio })))])
    .profiles;
}

test("rank distinct current workplace cues with aliases, including singletons and numbered roles", () => {
  const people = profiles(
    "Software engineer @SarvamAI",
    "Engineer at Sarvam AI",
    "SWE @sarvamai",
    "Design at Stripe | ex-AnotherFirm",
    "Senior ML engineer at Sarvam AI. Reading outside work.",
    "SDE-2 @ Amazon",
    "Designer @SarvamAI | Engineer at Sarvam AI",
    "Senior engineer at Amazon",
    "Previously at Stripe",
    "I love Stripe",
    "Former engineer @SarvamAI",
    "SWE @OtherTeam",
  );
  const aliases = [{ label: "Sarvam AI", aliases: ["@SarvamAI"] }];
  const rows = ranked(people, aliases, { indices: true });
  assert.deepEqual(rows, [
    { label: "Sarvam AI", current: 5, mentions: 6, indices: [0, 1, 2, 4, 6] },
    { label: "Amazon", current: 2, mentions: 2, indices: [5, 7] },
    { label: "@OtherTeam", current: 1, mentions: 1, indices: [11] },
    { label: "Stripe", current: 1, mentions: 3, indices: [3] },
  ]);
  assert.deepEqual(
    ranked(people, aliases),
    rows.map(({ indices, ...counts }) => counts),
  );
  assert.equal(reviewed(people, aliases[0]).current, 5);
  assert.deepEqual(
    discover(people, aliases).map((r) => r.label),
    ["Sarvam AI", "Stripe"],
  );
  assert.throws(() => reviewed(people, { label: "Amazon" }), /at least three/i);
});

test("the full organization ranking breaks ties by label regardless of mention counts", () => {
  const people = profiles(
    "Engineer at Zebras",
    "Founder of Antlers",
    "SWE at breeze",
    "SDE-II @ Amber",
    "Engineer at Maple",
    "Former employee at Zebras",
    "I use Zebras",
    ...Array.from({ length: 20 }, (_, i) => "Researcher at Studio" + i),
  );
  const rows = ranked(people);
  assert.equal(rows.length, 25);
  assert.deepEqual(
    rows.slice(0, 4).map((r) => r.label),
    ["Amber", "Antlers", "breeze", "Maple"],
  );
  assert.deepEqual(rows.at(-1), { label: "Zebras", current: 1, mentions: 3 });
  assert.deepEqual(ranked(people.slice().reverse()), rows);
  const ctx = {};
  runInNewContext(readFileSync(require.resolve("../employers"), "utf8"), ctx);
  assert.equal(JSON.stringify(ctx.WrapEmployers.ranked(people)), JSON.stringify(rows));
});

test("do not merge lookalikes, count a person twice per organization, or include nonpublic records", () => {
  const people = analyze([
    JSON.stringify([
      { id: "1", handle: "person1", bio: "SWE @ArcTeam | Engineer at Arc" },
      { id: "1", handle: "PERSON1", bio: "Engineer at Arc" },
      { id: "2", handle: "peer2", bio: "Engineer at Arc AI" },
      { id: "3", handle: "prior3", bio: "Engineer at Arc", protected: true },
      { id: "4", handle: "reused", bio: "SDE @ArcTeam" },
      { id: "5", handle: "Reused", bio: "ML Engineer at Arc" },
      { name: "No stable ID", bio: "Designer at Arc" },
      { id: "6", bio: "Staff engineer at Arc" },
      { id: "7", bio: "SWE @ArcTeams" },
    ]),
  ]).profiles;
  const names = ranked(people).map((r) => r.label);
  assert.deepEqual(names, ["Arc", "@ArcTeam", "@ArcTeams", "Arc AI"]);
  const rows = ranked(people, [{ label: "Arc", aliases: ["@ArcTeam"] }], { indices: true });
  assert.deepEqual(
    rows.map((r) => [r.label, r.current, r.indices]),
    [
      ["Arc", 2, [0, 6]],
      ["@ArcTeams", 1, [7]],
      ["Arc AI", 1, [1]],
    ],
  );
  assert.throws(
    () =>
      ranked(people, [
        { label: "Arc", aliases: ["@ArcTeam"] },
        { label: "Arc AI", aliases: ["@arcteam"] },
      ]),
    /unambiguous/,
  );
});

test("roles must point to an organization, not a generic subject, a wish, an ad or a past employer", () => {
  const people = profiles(
    "I work at home",
    "Designer at Product Design",
    "Engineer at Data Science",
    "Engineer at Generative AI",
    "Engineer at Open Source",
    "Working at Full Stack",
    "Developer at Software Development",
    "Designer at Freelance",
    "Engineer at Stealth Mode",
    "Engineer at Engineer",
    "PM at Self-employed",
    "Senior software developer at Acme (previously)",
    "Formerly, SDE-2 @ Amazon",
    "Hiring a developer at Lantern AI",
    "Investor in Stripe",
    "Fan of @SarvamAI",
    "I use Sarvam AI",
    "Researching Sarvam AI",
    "Interested in working at Sarvam AI",
    "My sister works at Acme",
    "I no longer work at Acme",
    "SWE @Arc.example",
    "SWE person@alpha",
    "Engineer at https://example.com/Arc",
    "ML engineer at Lantern AI?",
    "Want to be a designer at Stripe",
  );
  assert.deepEqual(ranked(people), []);
  assert.deepEqual(ranked([]), []);
});
