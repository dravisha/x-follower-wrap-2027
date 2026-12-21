const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { analyze } = require("../analysis");
const { simple } = require("../focus");
const { build, customize } = require("../model");
const { review } = require("../editorial");

function sample(bios, focus, other = {}) {
  const data = analyze([
    JSON.stringify(
      bios.map((bio, i) => ({
        handle: "private_" + i,
        name: "PrivateAlias",
        bio,
      })),
    ),
  ]);
  return build(data, {
    demo: true,
    highlights: { focus: typeof focus === "string" ? simple(focus) : focus, ...other },
  });
}
const credit = (i) => ({
  handle: "private_" + i,
  source: "https://sources.invalid/reference/" + i,
  roleSource: "https://sources.invalid/role/" + i,
});
const story = (i, group, fact) => ({ ...credit(i), group, field: "Example", fact });

test("research gaps follow the selected ranking and suggest relevant alternatives privately", () => {
  const m = sample(
    ["Actor", "Musician", "Researcher", "Musician", "Researcher", "Musician"],
    "Actors, Musicians, Researchers",
  );
  const before = JSON.stringify(m);
  const result = review(m);
  assert.equal(result.ready, false);
  assert.deepEqual(
    result.coverage.map((row) => row.group),
    ["Musicians", "Researchers", "Actors"],
  );
  assert.ok(result.coverage.every((row) => !row.covered && row.basis === "bios"));
  assert.equal(result.issues.length, 3);
  for (const [i, pattern] of [/chart/, /citations/, /gross/].entries()) {
    const issue = result.issues[i];
    assert.equal(issue.code, "missing-highlight");
    assert.match(issue.action, pattern);
    assert.match(issue.action, /another public candidate/);
  }
  assert.doesNotMatch(JSON.stringify(result), /PrivateAlias|private_|https/i);
  assert.equal(JSON.stringify(m), before);
});

test("frequency claims, praise and unscoped rankings cannot stand in for results", () => {
  const result = review(
    sample(["Founder", "Designer", "Engineer"], "Founders, Designers, Engineers", {
      milestones: [
        story(0, "Founders", "AI showed up 2.5× as often in founder bios as in the rest"),
        story(1, "Designers", "Many talented designers follow me"),
        story(2, "Engineers", "Built the world's largest private accelerator"),
      ],
    }),
  );
  assert.deepEqual(
    result.issues.map((i) => i.code),
    ["bio-comparison", "generic", "ranking-scope"],
  );
  assert.ok(result.coverage.every((row) => !row.covered));
  assert.match(result.issues[0].action, /financing/);
  assert.match(result.issues[1].action, /design award/);
  assert.match(result.issues[2].action, /release notes/);
  assert.doesNotMatch(JSON.stringify(result), /private accelerator|2.5×|invalid|private_/);
});

test("concrete work need not contain digits or a particular industry keyword", () => {
  const result = review(
    sample(["Author", "Founder", "Teacher"], "Writers, Founders, Educators", {
      milestones: [
        story(0, "Writers", "A debut novel won the North Shore Prize"),
        story(1, "Founders", "An AI chip cut inference cost by 43%"),
        story(2, "Educators", "A teacher’s course on glaciers entered the national curriculum"),
      ],
    }),
  );
  assert.equal(result.ready, true);
  assert.ok(result.coverage.every((row) => row.basis === "achievement" && row.covered));
});

test("repeated facts and unrelated discoveries leave a group without its own story", () => {
  const result = review(
    sample(["Designer", "Writer", "Musician", "Actor"], "Designers, Writers, Musicians", {
      milestones: [
        story(0, "Designers", "A designer’s playing cards won a national award."),
        story(1, "Writers", "A DESIGNER'S playing cards won a national award!"),
        story(3, undefined, "An actor starred in a film that grossed $20M"),
      ],
    }),
  );
  assert.deepEqual(
    result.issues.map((i) => [i.group, i.code]),
    [
      ["Writers", "repeated"],
      ["Musicians", "missing-highlight"],
    ],
  );
  assert.deepEqual(
    result.coverage.map((row) => row.covered),
    [true, false, false],
  );
});

test("only relevant corporate records, credited works and included reviewed counts cover a group", () => {
  const focus = simple("Actors, Founders, Writers");
  focus[2].details = [
    {
      label: "Prize winners",
      evidence: [{ handle: "private_2", source: "https://source.invalid/award" }],
    },
  ];
  const record = {
    ...credit(1),
    company: "PrivateAlias",
    space: "Energy",
    fundingUSD: 1000000,
    asOf: "2020-10-12",
  };
  const make = (founder) =>
    sample(["Actor", "Founder", "Writer", "Photographer"], focus, {
      works: [
        {
          ...credit(0),
          kind: "film",
          title: "Night Market",
          year: 2020,
          context: "Cast",
          asOf: "2021-01-03",
          group: "Actors",
        },
      ],
      founders: [{ ...record, ...credit(founder) }],
    });
  const m = make(1);
  const result = review(m);
  assert.equal(result.ready, true);
  assert.deepEqual(
    result.coverage.map((r) => r.basis),
    ["work", "organization", "reviewed-count"],
  );
  assert.doesNotMatch(JSON.stringify(result), /PrivateAlias|Night Market|private_|invalid/);
  assert.deepEqual(
    review(make(3)).issues.map((i) => i.group),
    ["Founders"],
  );
  customize(m, { omit: "1" });
  assert.deepEqual(
    review(m).issues.map((i) => i.group),
    ["Writers"],
  );
});

test("poor coverage and an empty group have different remedies even in the browser", () => {
  const m = sample(["Writer", "", ""], "Engineers");
  const context = {};
  runInNewContext(readFileSync(require.resolve("../editorial"), "utf8"), context);
  const result = context.WrapEditorial.review(m);
  assert.equal(JSON.stringify(result), JSON.stringify(review(m)));
  assert.deepEqual(
    review(m).issues.map((i) => i.code),
    ["coverage", "no-matches"],
  );
  assert.match(result.issues[0].action, /export/);
  assert.match(result.issues[1].action, /role terms/);
});

test("restating a group share is filler while an actual award mention counts", () => {
  const m = sample(["Writer", "Teacher"], "Writers, Educators", {
    milestones: [
      story(0, "Writers", "50% of my followers are writers"),
      story(1, "Educators", "A teaching team earned two honorable mentions at the fair"),
    ],
  });
  const result = review(m);
  assert.deepEqual(
    result.issues.map((i) => i.code),
    ["role-repeat"],
  );
  assert.deepEqual(
    result.coverage.map((g) => g.covered),
    [false, true],
  );
});

test("the CLI keeps editorial prompts out of the user's approval file", () => {
  const { mkdtempSync, writeFileSync, readdirSync, rmSync } = require("node:fs");
  const { join, resolve } = require("node:path");
  const dir = mkdtempSync(join(require("node:os").tmpdir(), "wrap-editorial-"));
  try {
    writeFileSync(
      join(dir, "rows.json"),
      JSON.stringify([
        { handle: "private_0", bio: "Actor" },
        { handle: "private_1", bio: "Actor, singer" },
      ]),
    );
    const run = (...args) =>
      require("node:child_process").execFileSync(
        process.execPath,
        [
          resolve(__dirname, "../scripts/generate.cjs"),
          "--input",
          "rows.json",
          "--focus",
          "Actors",
          "--groups",
          "selected",
          "--fictional",
          ...args,
        ],
        { cwd: dir, encoding: "utf8" },
      );
    const notes = run("--editorial");
    assert.match(notes, /Private editorial review/);
    assert.match(notes, /another public candidate/);
    assert.doesNotMatch(notes, /private_0/);
    assert.deepEqual(readdirSync(dir), ["rows.json"]);
    const full = run("--draft", "--review-file", "draft.txt");
    assert.ok(full.includes(notes.trim()));
    assert.doesNotMatch(
      readFileSync(join(dir, "draft.txt"), "utf8"),
      /Private editorial|another public candidate|private_0/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
