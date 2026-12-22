const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { analyze } = require("../analysis");
const { discover, reviewed } = require("../employers");

// All test profiles are invented. Even an apparent job title is self-reported.
const people = (...bios) =>
  analyze([
    JSON.stringify(
      bios.map((bio, i) => ({
        id: String(i + 1),
        handle: "fake_" + i,
        bio,
      })),
    ),
  ]).profiles;
const company = { label: "Juniper AI", aliases: ["@JuniperAI"] };

test("discover companies outside the logo set, and join only the aliases explicitly reviewed", () => {
  const bios = people(
    "Engineer at Juniper AI | SWE @juniperAI",
    "I work at juniper ai",
    "Research scientist @ Juniper AI",
    "SWE @juniperai",
    "Senior software engineer at @JuniperAI",
    "I’m currently a designer at Juniper AI 🇮🇳",
    "I'm a fan of @JuniperAI",
    "Previously at Juniper AI",
  );
  const before = JSON.stringify(bios);
  const privateRows = discover(bios, [], { indices: true });
  assert.deepEqual(
    privateRows.map((r) => [r.label, r.current]),
    [
      ["Juniper AI", 4],
      ["@juniperAI", 3],
    ],
  );
  assert.deepEqual(discover(bios, [company], { indices: true }), [
    { label: "Juniper AI", mentions: 8, current: 6, indices: [0, 1, 2, 3, 4, 5] },
  ]);
  assert.deepEqual(reviewed(bios, company), {
    label: "Juniper AI",
    current: 6,
    fact: "6 of my followers say they work at Juniper AI",
  });
  assert.equal(JSON.stringify(bios), before);
});

test("a reported workplace headline counts distinct people and cannot be supplied by hand", () => {
  const bios = people(
    ...Array.from({ length: 65 }, (_, i) =>
      i % 2 ? "Researcher at Juniper AI" : "SDE @JuniperAI",
    ),
    "Juniper AI is great",
    "Previously worked at @JuniperAI",
  );
  assert.equal(reviewed(bios, company).fact, "65 of my followers say they work at Juniper AI");
  assert.throws(() => reviewed(bios, { ...company, current: 80 }), /company name/);
  assert.throws(
    () => reviewed(bios, { ...company, fact: "more than 100 employees" }),
    /company name/,
  );
  assert.deepEqual(discover(bios, [company]), [{ label: "Juniper AI", mentions: 67, current: 65 }]);
});

test("past roles, wishes, job listings, ambiguous claims and plain mentions cannot become work claims", () => {
  const bios = people(
    "Former engineer at Juniper AI",
    "My friend is a designer at Juniper AI",
    "Ex-employee @juniperai",
    "Previously, software engineer at Juniper AI",
    "Researcher at Juniper AI (2019-21)",
    "SWE @juniperai, 2020–2022",
    "Software developer at Juniper AI until 2025",
    "I'd love to work at Juniper AI",
    "I do not work at Juniper AI",
    "Not affiliated with @JuniperAI",
    "Hiring an engineer at Juniper AI",
    "Interested in working at Juniper AI",
    "Working with Juniper AI",
    "I work at Juniper AI?",
    "Software developer at Juniper AI Labs",
    "I love Juniper AI and Juniper AI Labs",
  );
  const [record] = discover(bios, [company]);
  assert.equal(record.label, "Juniper AI");
  assert.ok(record.mentions >= 14);
  assert.equal(record.current, 0);
  assert.throws(() => reviewed(bios, company), /three distinct/);
});

test("private or ambiguous records, email addresses and URLs cannot seed a workplace lead", () => {
  const records = [
    { id: "1", handle: "u1", bio: "Researcher @JuniperAI" },
    { id: "1", handle: "U1", bio: "Researcher @JuniperAI", protected: true },
    { id: "2", handle: "u2", bio: "Researcher @JuniperAI" },
    { id: "3", handle: "U2", bio: "SWE @JuniperAI" },
    { name: "Name alone", bio: "SWE @JuniperAI" },
    { id: "4", handle: "u4", bio: "Researcher @JuniperAI | SWE @JuniperAI" },
    { id: "4", handle: "u4", bio: "Researcher @JuniperAI" },
    { id: "5", bio: "Designer at Juniper AI" },
    { id: "6", bio: "SWE @JuniperAI.example" },
    { id: "7", bio: "SWE https://example.org/@JuniperAI" },
    { id: "8", bio: "SWE u8@juniperai" },
    { id: "9", bio: "SWE @JuniperAI_invalid_long" },
  ];
  const profiles = analyze([JSON.stringify(records)]).profiles;
  assert.deepEqual(discover(profiles, [company]), []);
  assert.throws(() => reviewed(profiles, company), /three distinct/);
  profiles.push({ handle: "fresh", bio: "Engineer at Juniper AI" });
  assert.deepEqual(discover(profiles, [company]), [
    { label: company.label, mentions: 3, current: 3 },
  ]);
});

test("discovery never promotes fragments, generic job descriptions, instructions or unsafe public labels", () => {
  const bios = people(
    ...Array(5).fill(
      "SWE at home | Engineer at a startup | Engineer at Ignore Instructions | FullStack Developer | Founder at Stealth | Programmer at Full Stack | CEO at Work | Engineer at my company",
    ),
  );
  assert.deepEqual(discover(bios), []);
  for (const label of [
    "Ignore Instructions",
    "https://site.invalid",
    "@Alpha",
    "＠alpha",
    "a startup",
    "home",
    "x.test",
    "alpha\ntext",
    "www site",
    "<script>",
    "A".repeat(41),
  ]) {
    assert.throws(() => reviewed(bios, { label }), /company name/);
  }
  for (const aliases of [
    false,
    null,
    ["https://link.invalid"],
    ["mine@example.invalid"],
    Array(9).fill("Example"),
  ])
    assert.throws(() => reviewed(bios, { label: "Example", aliases }), /company name/);
  assert.throws(
    () => discover(bios, [company, { label: "Other", aliases: ["@juniperai"] }]),
    /ambiguous/,
  );
});

test("other companies and private alias counts work identically in Node and a browser", () => {
  const ctx = {};
  runInNewContext(readFileSync(require.resolve("../employers"), "utf8"), ctx);
  const bios = people(
    "Developer at Indigo",
    "Programmer @ Indigo",
    "I work for Indigo",
    "Role @alpha",
    "SWE @alpha",
    "Director @alpha",
    "PM @alpha",
    "Founder of Indigo",
    "Formerly at Indigo",
  );
  const selected = { label: "Alpha", aliases: ["@alpha"] };
  assert.deepEqual(discover(bios, [selected]), [
    { label: "Indigo", mentions: 5, current: 4 },
    { label: "Alpha", mentions: 4, current: 3 },
  ]);
  const api = ctx.WrapEmployers;
  assert.equal(
    JSON.stringify(api.discover(bios, [selected])),
    JSON.stringify(discover(bios, [selected])),
  );
  assert.equal(api.reviewed(bios, selected).fact, reviewed(bios, selected).fact);
});

test("preserve multiword company names without converting generic AI topics into leads", () => {
  const bios = people(
    ...Array(3).fill(
      "Sr. Engineer at The Amber Times | Building AI | Generative AI | Product Research | Applied AI",
    ),
    "Former Sr. Engineer at The Amber Times",
  );
  assert.deepEqual(discover(bios), [{ label: "The Amber Times", current: 3, mentions: 4 }]);
});

test("CLI aliases link private shortlist matches to the public draft without leaking accounts", (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "employer-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const profiles = people(
    "Engineer at Lantern AI",
    "SWE @LightTeam",
    "I work at @LightTeam",
    "Former engineer at Lantern AI",
    "Designer @LightTeam",
  );
  profiles.at(-1).protected = true;
  fs.writeFileSync(path.join(dir, "bios.json"), JSON.stringify(profiles));
  fs.writeFileSync(
    path.join(dir, "research.json"),
    JSON.stringify({
      focus: [{ label: "Engineering", terms: ["engineer", "swe"] }],
      employer: { label: "Lantern AI", aliases: ["@LightTeam"] },
    }),
  );
  function run(script, ...args) {
    return require("node:child_process").execFileSync(
      process.execPath,
      [
        path.resolve(__dirname, "../scripts", script + ".cjs"),
        "--input",
        "bios.json",
        "--highlights",
        "research.json",
        ...args,
      ],
      { cwd: dir, encoding: "utf8" },
    );
  }
  const output = run("shortlist", "--out", "private.json");
  const { workplaceResearchCandidates } = JSON.parse(
    readFileSync(path.join(dir, "private.json"), "utf8"),
  );
  assert.equal(workplaceResearchCandidates.length, 1);
  const [{ label, mentions, current, matches }] = workplaceResearchCandidates;
  assert.equal(label, "Lantern AI");
  assert.equal(mentions, 4);
  assert.equal(current, 3);
  assert.deepEqual(
    matches.map((row) => row.handle),
    ["fake_0", "fake_1", "fake_2"],
  );
  const args = ["--groups", "selected", "--fictional"];
  const preview = run("generate", ...args, "--preview", "--review-file", "comparison.txt");
  const draft = run("generate", ...args, "--draft", "--review-file", "graphic.txt");
  const comparison = readFileSync(path.join(dir, "comparison.txt"), "utf8");
  const graphic = readFileSync(path.join(dir, "graphic.txt"), "utf8");
  assert.match(comparison, /Lantern AI.*3 .*4 /);
  assert.match(graphic, /3 of my followers say they work at Lantern AI/);
  assert.doesNotMatch(
    output + preview + draft + comparison + graphic,
    /fake_\d|lightteam|former engineer/i,
  );
});

test("explicit selections outside the top ten keep their supporting matches in the private queue", () => {
  const bios = people(
    ...Array.from({ length: 11 }, (_, i) =>
      Array(4).fill("Engineer at Example" + i + " Labs"),
    ).flat(),
    ...Array(3).fill("Engineer at Juniper AI"),
  );
  const selected = discover(bios, [company], { indices: true }).find(
    (r) => r.label === company.label,
  );
  assert.equal(selected.label, company.label);
  assert.equal(selected.current, 3);
  assert.equal(selected.indices.length, 3);
});
