const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { build } = require("../model");
const { simple } = require("../focus");
const { inspect } = require("../choice");
const { questions } = require("../interview");

function scan(batches, labels) {
  const rows = batches.flatMap(([count, bio]) =>
    Array.from({ length: count }, () => ({
      name: "HiddenAlias",
      bio,
    })),
  );
  const data = analyze([JSON.stringify(rows)]);
  const focus = labels && simple(labels);
  const m = build(data, { highlights: { focus } });
  return [m, inspect(data, focus)];
}

test("lineup choice comes first and leaves space for every role and a public-name opt-in", () => {
  const prompts = questions(
    ...scan(
      [
        [30, "engineer AI"],
        [25, "writer with bylines"],
        [20, "founder"],
        [15, "student"],
        [10, "exploring"],
        [25, ""],
      ],
      "Founders, Engineers, Learners",
    ),
  );
  assert.equal(prompts.length, 5);
  assert.match(
    prompts[0],
    /Engineers, Founders, and Students.*Engineers, Writers, and Founders.*mix\?/,
  );
  assert.match(prompts[1], /Engineers.*verify current employers.*team logos.*helped build/);
  assert.match(prompts[2], /Founders.*all distinct companies.*top five or ten.*industr/);
  assert.match(prompts[3], /Students.*fields of study.*competition wins/);
  assert.match(prompts[4], /bylines.*other fields.*anonymous by default.*verified public names/);
  assert.ok(prompts.every((s) => s.endsWith("?") && !s.includes("\n")));
  assert.doesNotMatch(prompts.join(" "), /HiddenAlias|%|exploring|token|bios matched/i);
});

test("creative audiences get concrete credit checks instead of topic frequencies", () => {
  const prompts = questions(
    ...scan(
      [
        [20, "writer books"],
        [20, "writer"],
        [30, "designer"],
        [20, "educator"],
        [10, "product"],
      ],
      "Educators, Designers, Writers",
    ),
  );
  assert.equal(prompts.length, 4);
  assert.match(prompts[0], /Writers.*books.*literary prizes.*bylines/);
  assert.match(prompts[1], /Designers.*award-winning projects.*studio/);
  assert.match(prompts[2], /Educators.*courses.*teaching awards/);
  assert.match(prompts[3], /anonymous by default.*verified public names/);
  assert.doesNotMatch(prompts.join(" "), /largest groups|funding|team logos|sports|film|%/);
});

test("actors, musicians and athletes have distinct ways to verify public accomplishments", () => {
  const [model, choice] = scan(
    [
      [12, "voice actor"],
      [8, "actress"],
      [4, "actor"],
      [10, "songwriter"],
      [8, "athlete"],
      [5, "theater fan and movie lover"],
      [3, "tracking threat actors"],
      [2, "building an actor framework"],
    ],
    "Musicians, Athletes, Actors",
  );
  assert.deepEqual(
    choice.selected.map((g) => [g.label, g.count]),
    [
      ["Actors", 24],
      ["Musicians", 10],
      ["Athletes", 8],
    ],
  );
  const prompts = questions(model, choice);
  assert.match(prompts[0], /Actors.*verify.*top credited films.*roles.*awards/);
  assert.match(prompts[1], /Musicians.*hit songs.*performed or wrote.*peak positions.*charts/);
  assert.match(prompts[2], /Athletes.*official records.*championship.*national team/);
  assert.match(prompts[3], /anonymous by default/);
  assert.doesNotMatch(prompts[3], /journalism|sports|TV credits|recordings/);
  assert.doesNotMatch(prompts.join(" "), /%|followers won|followers starred/);
});

test("research questions use familiar signals without echoing profile data or AI comparisons", () => {
  const prompts = questions(
    ...scan(
      [
        [20, "engineer AI robotics"],
        [40, "engineer"],
        [8, "AI music"],
        [1, "Musician. Released a single."],
        [32, "Confidential PrivateWord"],
      ],
      "Engineers",
    ),
  );
  assert.match(prompts[0], /robotics projects/);
  assert.match(prompts[1], /recording or songwriting credits/);
  assert.doesNotMatch(prompts.join(" "), /%|times more|AI|Confidential|PrivateWord|HiddenAlias/);
});

test("investor research separates fund size from assets and avoids repeating completed checks", () => {
  const [m, choice] = scan(
    [
      [20, "engineer"],
      [15, "investor"],
      [10, "founder"],
      [5, "researcher"],
    ],
    "Founders, Engineers, Investors",
  );
  const prompts = questions(m, choice);
  assert.match(
    prompts[1],
    /Investors.*funds.*partners.*managing directors.*sizes.*assets under management/,
  );
  const revised = questions({ ...m, reviewed: true, raised: "$3M", aum: "$1B" }, choice);
  assert.doesNotMatch(revised.join(" "), /verify current employers|assets under management/);
  assert.match(revised[1], /funds.*how much each raised.*deals/);
});

test("research follows top roles when none are specified and supports user-defined roles", () => {
  const ranked = questions(
    ...scan([
      [12, "researcher"],
      [24, "journalist"],
      [2, "teacher"],
    ]),
  );
  assert.match(ranked[0], /Journalists.*newsroom roles.*journalism awards/);
  assert.match(
    ranked[1],
    /Researchers.*lab affiliations.*most-cited published papers.*venues.*dated citation counts.*sources/,
  );
  const other = questions(...scan([[20, "curators"]], "Curators"));
  assert.match(other[0], /Curators.*projects.*leadership roles.*verify/);
  assert.match(other.at(-1), /anonymous by default/);
});

test("narrowing a definition is explicit and sparse input produces no filler", () => {
  const prompts = questions(
    ...scan(
      [
        [1, "student"],
        [2, "learning"],
      ],
      "Learners",
    ),
  );
  assert.match(prompts[0], /Students.*specific skill/);
  assert.deepEqual(questions(...scan([[1, "A quiet walk"]])), []);
});

test("the interview checks public evidence, skips reviewed work and avoids protected signals", () => {
  const rows = [
    { bio: "Engineer. Open-source maintainer. Using NVIDIA tools." },
    { bio: "Writer with a newsletter" },
    { bio: "Teacher. Published a course" },
    { bio: "Actor with film credits", protected: true },
    { bio: "Engineer working on robotics", protected: true },
    { bio: "Artist. Solo exhibition in HiddenPlace" },
  ];
  const data = analyze([JSON.stringify(rows.map((row, i) => ({ handle: "hidden_" + i, ...row })))]);
  const focus = simple("Engineers, Writers, Educators");
  const model = build(data, { highlights: { focus } });
  const choice = inspect(data, focus, model);
  const prompts = questions(model, { ...choice, decided: true });
  assert.match(prompts[0], /current roles at NVIDIA.*open-source.*repositories/);
  assert.match(prompts[1], /newsletter bylines.*archives/);
  assert.match(prompts[2], /course titles and instructor credits/);
  assert.match(prompts[3], /exhibitions.*anonymous by default/);
  assert.doesNotMatch(prompts.join(" "), /HiddenPlace|film|acting|robotics/);
  const reviewed = questions({ ...model, milestones: [{ group: "Writers" }] }, choice);
  assert.doesNotMatch(reviewed.join(" "), /Writers|newsletter/);
});

test("browser questions only suggest fields with distinct roles in the model", () => {
  const [model] = scan(
    [
      [3, "Engineer designing film equipment"],
      [2, "Songwriter"],
    ],
    "Engineers",
  );
  const prompts = questions(model, { selected: model.focus.sections, top: [] });
  assert.match(prompts[1], /recording credits/);
  assert.doesNotMatch(prompts.join(" "), /sports|film|TV credits|competition results/);
});

test("a second role on the same profile cannot repeat a credit as an outside lead", () => {
  const [model, choice] = scan(
    [
      [2, "Teacher"],
      [1, "Lecturer and course creator"],
      [1, "Video creator"],
    ],
    "Educators",
  );
  const prompts = questions(model, choice);
  assert.match(prompts[0], /course titles/);
  assert.doesNotMatch(prompts.join(" "), /other fields/);
});
