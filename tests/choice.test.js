const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { inspect } = require("../choice");
const { simple, summarize } = require("../focus");
const { build } = require("../model");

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
  assert.match(
    choice.question,
    /Engineers, Founders, and Students.*Engineers, Writers, and Founders.*mix\?/,
  );
  for (const [options, preview] of [
    [focus, choice.selected],
    [choice.topFocus, choice.top],
  ]) {
    const rendered = summarize(data.profiles, options).sections;
    assert.deepEqual(
      rendered.map(({ label, count, definition }) => ({ label, count, definition })),
      preview.map(({ label, count, definition }) => ({ label, count, definition })),
    );
    assert.ok(preview.every(({ insight }) => insight.length > 0));
  }
});

test("ties favor the user, and overlapping roles cannot stand in for different audiences", () => {
  const choice = inspect(
    sample("writer", "artist", "engineer", "teacher"),
    simple("Artists, Writers"),
  );
  assert.equal(choice.required, false);
  assert.equal(choice.reason, "");
  assert.equal(choice.question, "");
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
    assert.match(choice.question, /Students.*specific skill\?/);
  }
  assert.equal(inspect(data, simple("Students")).required, false);
});

test("original and alternative groups get distinct, anonymous research leads", () => {
  const data = sample(
    "Writer and published author. Wrote a book. PrivateAlias",
    "Engineer, open-source contributor and open source maintainer",
    "Engineer who shipped an app",
    "Actor with TV credits",
    "Actor who starred in a play",
    "Actor at https://test.invalid/film",
    "Actor with film credits",
  );
  data.profiles.at(-1).protected = true;
  const choice = inspect(data, simple("Writers, Engineers"));
  assert.deepEqual(labels(choice.selected), ["Engineers", "Writers"]);
  assert.deepEqual(labels(choice.top), ["Actors", "Engineers"]);
  assert.match(choice.selected[0].insight, /^1 bio mentions open-source contributions.*Unverified/);
  assert.match(
    choice.selected[1].insight,
    /^1 bio mentions writing or publishing credits.*Unverified/,
  );
  assert.match(choice.top[0].insight, /^2 bios mention acting or screen credits.*Unverified/);
  assert.equal(choice.selected[0].insight, choice.top[1].insight);
  assert.doesNotMatch(
    JSON.stringify(choice),
    /PrivateAlias|private_|test\.invalid|starred in a play/,
  );
  const sparse = inspect(sample("writer"), simple("Writers, Artists"));
  assert.match(sparse.selected[0].insight, /^Check book titles.*publisher catalogues/);
  assert.match(sparse.selected[1].insight, /No bios matched/);
});

test("group-specific verified reviews outrank text clues and never move to an unrelated role", () => {
  const data = sample(
    "Author of a book",
    "Writer",
    "Writer",
    "Musician released an album",
    "Songwriter",
    "Engineer",
    "Actor",
    "Actor",
    "Actor",
    "Actor",
  );
  const focus = simple("Engineers, Musicians, Writers");
  focus[1].details = [
    {
      label: "Charting artists",
      evidence: [{ handle: "private_3", source: "https://charts.test/credits" }],
    },
  ];
  const fact = "Won a prize for a debut novel";
  const model = build(data, {
    highlights: {
      focus,
      milestones: [
        {
          handle: "private_0",
          group: "Writers",
          field: "Books",
          fact,
          roleSource: "https://publisher.test/example",
          source: "https://awards.test/result",
        },
      ],
    },
  });
  const choice = inspect(data, focus, model);
  assert.deepEqual(labels(choice.top), ["Actors", "Writers", "Musicians"]);
  assert.match(choice.selected[0].insight, /Reviewed.*debut novel/);
  assert.match(choice.selected[1].insight, /Charting artists.*1 verified/);
  assert.match(choice.top[0].insight, /^Check cast lists.*worldwide box office/);
  assert.equal(choice.selected[0].insight, choice.top[1].insight);
  assert.equal(choice.selected[1].insight, choice.top[2].insight);
  assert.doesNotMatch(JSON.stringify(choice), /private_|https:|roleSource|charts\.test/);
});

test("music, product and academic clues count actual bio phrases only", () => {
  const data = sample(
    "Musician. Released a single.",
    "Engineer shipped products",
    "Researcher, published papers",
    "Researcher @published",
    "Developer. Open source enthusiast",
  );
  const choice = inspect(data, simple("Engineers, Musicians, Researchers"));
  assert.match(choice.selected[0].insight, /^1 bio mentions published research/);
  assert.match(choice.selected[1].insight, /^1 bio mentions shipped products or projects/);
  assert.match(choice.selected[2].insight, /^1 bio mentions recording or songwriting credits/);
});

test("company totals keep their full-export scope when only some founders mention a role", () => {
  const data = sample("founder", "private pilot", "engineer", "engineer");
  const focus = simple("Founders");
  const founders = [0, 1].map((i) => ({
    handle: "private_" + i,
    company: "Hidden Company " + i,
    space: "Robotics",
    roleSource: "https://company.test/role",
    source: "https://company.test/release",
    asOf: "2020-01-01",
    fundingUSD: 1000000,
  }));
  const model = build(data, { highlights: { focus, founders } });
  const choice = inspect(data, focus, model);
  assert.match(choice.selected[0].insight, /full export, 2 companies raised \$2M/);
  assert.doesNotMatch(choice.top[0].insight, /companies|\$2M/);
  assert.doesNotMatch(JSON.stringify(choice), /Hidden Company|private_|company\.test/);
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

test("newly suggested engineering roles surface company leads without claiming employment", () => {
  const data = sample(
    "Writer",
    "Engineer at NVIDIA",
    "SWE formerly at NVIDIA",
    "Engineer using OpenAI",
    "Engineer see https://test.invalid/Oracle",
    "Engineer at Amazon",
  );
  data.profiles.at(-1).protected = true;
  const result = inspect(data, simple("Writers"));
  assert.equal(result.top[0].label, "Engineers");
  assert.match(result.top[0].insight, /NVIDIA \(2\), OpenAI \(1\).*Employment is unverified/);
  assert.doesNotMatch(result.top[0].insight, /Amazon|Oracle/);
});

test("a company mention cannot hide a project and newsletter frequency cannot hide a book", () => {
  const data = sample(
    "Engineer using NVIDIA tools. Open-source maintainer",
    "Writer. Weekly newsletter",
    "Novelist with a newsletter",
    "Author. Published a book",
    "Creator and podcast host",
  );
  const choice = inspect(data, simple("Creators, Engineers, Writers"));
  assert.match(choice.selected[0].insight, /^1 bio mentions writing or publishing credits/);
  assert.match(choice.selected[1].insight, /1 bio mentions show or channel credits/);
  assert.match(choice.selected[2].insight, /open-source.*NVIDIA \(1\).*employment.*unverified/);
});

test("bare roles get a specific source to check and protected-only groups stay private", () => {
  const data = sample("Teacher", "Inventors", "Athlete and Olympic medalist", "Photographer");
  data.profiles[2].protected = true;
  const choice = inspect(data, simple("Educators, Inventors, Athletes"));
  assert.match(choice.selected[0].insight, /Check course titles.*catalogues/);
  assert.match(choice.selected[1].insight, /Check inventor credits.*patent records/);
  assert.match(choice.selected[2].insight, /Only protected profiles/);
  assert.doesNotMatch(JSON.stringify(choice), /medal|Olympic/);
});

test("engineering research questions can discover a workplace beyond the logo set", () => {
  const data = sample(
    "Engineer at Juniper AI",
    "Lead engineer at Juniper AI",
    "SWE at Juniper AI",
    "Designer at Juniper AI",
    "Engineer at Google DeepMind",
    "Researcher at @PrivateTeam",
  );
  const focus = simple("Engineers");
  const m = build(data, { highlights: { focus } });
  const choice = inspect(data, focus, m);
  assert.match(choice.selected[0].insight, /Juniper AI \(3\).*Employment is unverified/);
  assert.doesNotMatch(JSON.stringify(choice), /private_|@PrivateTeam/i);
  const { questions } = require("../interview");
  assert.match(questions(m, choice).join(" "), /check for current roles at Juniper AI/);
});
