// Exercise the public copy and its private review with invented local records.
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { simple } = require("../focus");
const { build, customize } = require("../model");
const { review } = require("../editorial");
const { infographicDraft } = require("../render");

const bios = [
  "Engineer. Robots, jazz and open source",
  "Engineer. Robotics, jazz and open source",
  "Writer. Robotics, jazz and open source",
  "Engineer. Robotics and open source",
  "Actor, singer and researcher",
];
const data = analyze([JSON.stringify(bios.map((bio, i) => ({ bio, handle: "hidden_" + i })))]);
const source = (i) => ({
  handle: "hidden_" + i,
  roleSource: "https://roster.invalid/" + i,
  source: "https://credit.invalid/" + i,
});
function wrap(groups, extra) {
  return build(data, { demo: true, highlights: { focus: simple(groups), ...extra } });
}
function draft(m) {
  const sections = infographicDraft(m);
  assert.doesNotMatch(JSON.stringify(sections), /hidden_|\.invalid|another public candidate/i);
  return Object.fromEntries(sections.map((s) => [s.label, s.rows.join("\n")]));
}
const engineer = {
  ...source(0),
  group: "Engineers",
  field: "Robotics",
  fact: "An engineer built vineyard robots",
};
const author = {
  ...source(2),
  group: "Writers",
  field: "Books",
  fact: "A debut novel won 4 prizes",
};
const mixed = (second = author) => wrap("Writers, Engineers", { milestones: [engineer, second] });
function collection(kind, group, context, measures) {
  const works = measures.map((measure, i) => ({
    ...source(4),
    kind,
    group,
    context,
    title: i ? "Old Harbor" : "New Tide",
    year: 2023 - i,
    asOf: "2024-06-01",
    ...measure,
  }));
  return draft(wrap(group, { works }));
}

const cases = {
  "The strongest work can lead while the most common role stays first"() {
    const m = mixed();
    const first = draft(m);
    assert.ok(first.Header.includes(author.fact));
    const audience = first["Audience percentages"];
    assert.match(audience, /60\.0%.*Engineers[\s\S]*20\.0%.*Writers/);
    customize(m, { lead: "Engineers" });
    const edited = draft(m);
    assert.ok(edited.Header.includes(engineer.fact));
    assert.equal(edited["Audience percentages"], audience);
    assert.ok(edited["Featured achievements"].includes(author.fact));
  },
  "Film grosses, chart peaks and citations rank in their own units"() {
    const cases = [
      [
        "film",
        "Actors",
        "Cast",
        [{ grossUSD: 2e6 }, { grossUSD: 5e6 }],
        "Filmography",
        /\$5M worldwide/i,
      ],
      ["song", "Musicians", "Local Singles", [{ peak: 5 }, { peak: 1 }], "Song chart", /No\. 1\b/i],
      [
        "paper",
        "Researchers",
        "Reef Letters",
        [
          { citations: 12, index: "Reef" },
          { citations: 52, index: "Reef" },
        ],
        "Papers and citations",
        /52 citations/i,
      ],
    ];
    for (const [kind, group, context, values, section, metric] of cases) {
      const d = collection(kind, group, context, values);
      assert.match(d.Header, /Old Harbor/);
      assert.match(d.Header, metric);
      assert.match(d.Header, /among.*checked/i);
      assert.match(d[section], /New Tide/);
      assert.ok(d.Credit.includes(context));
    }
  },
  "Science and screen editions place evidence and audience in different reading orders"() {
    for (const [group, field, fact] of [
      ["Researchers", "Acoustics", "A paper mapped the sound of a coral reef"],
      ["Actors", "Animation", "A short film premiered at a documentary festival"],
    ]) {
      const m = wrap("Writers, Engineers, " + group, {
        milestones: [engineer, author, { ...source(4), group, field, fact }],
      });
      const sections = Object.keys(draft(m));
      const story = sections.indexOf("Featured achievements"),
        audience = sections.indexOf("Audience percentages");
      assert.ok(story > 0 && audience > 0);
      assert.equal(story < audience, group === "Researchers");
    }
  },
  "A tied or incomparable chart keeps both records without a winner"() {
    for (const second of [{ peak: 3 }, { peak: 1, context: "Regional Airplay" }]) {
      const d = collection("song", "Musicians", "Local Singles", [{ peak: 3 }, second]);
      assert.doesNotMatch(d.Header, /highest|Old Harbor|New Tide/i);
      assert.match(d["Song chart"], /Old Harbor/);
      assert.match(d["Song chart"], /New Tide/);
    }
  },
  "A topic chart adds interests beyond the approved projects"() {
    const d = draft(mixed());
    const topics = d["Topics in follower bios"];
    assert.match(topics, /80\.0%.*Open source[\s\S]*60\.0%.*Jazz/);
    assert.doesNotMatch(topics, /robot|engineer|writer/i);
    for (const item of [engineer, author])
      assert.equal(Object.values(d).join("\n").split(item.fact).length - 1, 1);
  },
  "A word ratio triggers a relevant follow-up and a stronger replacement clears it"() {
    const weak = mixed({ ...author, fact: "AI occurs 3× as often in writer bios" });
    const result = review(weak);
    assert.equal(result.ready, false);
    assert.deepEqual(
      result.issues.map((i) => i.group),
      ["Writers"],
    );
    assert.match(result.issues[0].action, /publisher|byline/);
    assert.ok(draft(weak).Header.includes(engineer.fact));
    assert.equal(review(mixed()).ready, true);
  },
};
let passed = 0;
for (const [name, run] of Object.entries(cases)) {
  try {
    run();
    passed++;
    console.log("PASS", name);
  } catch (error) {
    console.error("FAIL", name, "—", error.message.replace(/\s+/g, " ").slice(0, 240));
  }
}
console.log(passed + "/" + Object.keys(cases).length + " editorial scenarios passed");
if (passed !== Object.keys(cases).length) process.exitCode = 1;
