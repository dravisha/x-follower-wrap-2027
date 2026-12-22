const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze, hasFounderTerm } = require("../analysis");
const { simple, members, summarize } = require("../focus");
const { inspect } = require("../choice");
const { breakdown } = require("../fields");

function bios(...lines) {
  return analyze([JSON.stringify(lines.map((bio, i) => ({ handle: "dummy_" + i, bio })))]);
}

test("discovery counts the union once, then renders the exact same group", () => {
  const data = bios(
    "Engineer, developer and programmer",
    "SWE",
    "SDE2",
    "Full stack dev",
    "Software developer",
    "Founder",
    "Founder",
    "Designer",
  );
  const { top, topFocus } = inspect(data);
  assert.deepEqual(
    top.map(({ label, count }) => [label, count]),
    [
      ["Engineers & developers", 5],
      ["Founders", 2],
      ["Designers", 1],
    ],
  );
  assert.match(top[0].definition, /engineer, developer/);
  assert.equal(summarize(data.profiles, topFocus).sections[0].count, 5);
  for (const label of [
    "Engineers & developers",
    "Engineers and developers",
    "Developers / engineers",
  ]) {
    const [row] = members(data.profiles, simple(label));
    assert.equal(row.rows.length, 5);
    assert.equal(row.label, label);
  }
  // A deliberate split keeps the narrower definitions, including their overlap.
  const split = inspect(data, simple("Engineers, Developers"));
  assert.equal(split.required, false);
  assert.deepEqual(
    split.selected.map(({ label, count }) => [label, count]),
    [
      ["Engineers", 3],
      ["Developers", 3],
    ],
  );
});

test("a custom combined group is never offered its components as replacements", () => {
  for (const roles of [["engineer"], ["developer"], ["engineer", "developer"]]) {
    const data = bios(
      ...roles.flatMap((role) => Array(5).fill(role)),
      "architect",
      "founder",
      "designer",
    );
    const combined = { label: "Tech builders", terms: ["engineer", "developer", "architect"] };
    const focus = [combined, ...simple("Founders, Designers")];
    const result = inspect(data, focus);
    assert.equal(result.required, false);
    assert.deepEqual(
      result.top.map((g) => g.label),
      ["Tech builders", "Founders", "Designers"],
    );
    assert.equal(result.top[0].count, roles.length * 5 + 1);
    assert.deepEqual(result.topFocus[0], combined);
    const shifted = inspect(
      bios(...data.profiles.map((p) => p.bio), "writer", "writer", "writer"),
      focus,
    );
    assert.deepEqual(
      shifted.top.map((g) => g.label),
      ["Tech builders", "Writers", "Founders"],
    );
    assert.equal(shifted.required, true);
  }
});

test("fundraising, work in fintech and finance interests do not imply investing", () => {
  const data = bios(
    "Fintech engineer at a payments startup",
    "Engineer at a bank. Finance and stocks",
    "Developing tools for financial markets",
    "Raised funds",
    "Angel investor in fintech",
    "VC",
    "Fund manager",
    "Investidora",
    "Inversora",
    "Investor and fund manager",
  );
  assert.equal(data.themes.find((t) => t.label === "Finance & investing").count, 6);
  const [group] = members(data.profiles, simple("Investors"));
  assert.deepEqual(
    group.rows.map(({ p }) => p),
    data.profiles.slice(4),
  );
  assert.deepEqual(breakdown(data.profiles.slice(0, 4)).slices, [
    { label: "Engineering", count: 2 },
  ]);
  assert.ok(!bios("Fintech engineer").themes.some((t) => /invest/i.test(t.label)));
});

test("marketers include campaign and functional job titles, excluding standalone growth and sales", () => {
  const data = bios(
    "Marketer",
    "Growth marketing lead",
    "Head of growth",
    "Chief marketing officer",
    "CMO",
    "GTM",
    "PMM",
    "SEO specialist",
    "Social media manager",
    "Brand strategist. Led a campaign",
    "Sales",
    "Personal growth",
    "Brand enthusiast",
    "https://foo.invalid/marketing @marketer",
  );
  for (const label of ["Marketing", "Marketers", "Marketer"]) {
    const [group] = members(data.profiles, simple(label));
    assert.deepEqual(
      group.rows.map(({ p }) => p),
      data.profiles.slice(0, 10),
    );
  }
  const { top } = inspect(data);
  assert.equal(top[0].label, "Marketers");
  assert.equal(top[0].count, 10);
  assert.match(top[0].insight, /1 bio mentions campaign credits/);
  assert.equal(breakdown(data.profiles).slices[0].label, "Marketing");
});

test("multilingual founder matching is consistent across discovery, analysis and research", () => {
  const founders = [
    "Fundadora",
    "Cofundador",
    "Fondatrice",
    "Mitgründerin",
    "संस्थापक",
    "联合创始人",
  ];
  const excluded = [
    "FundadoraExtra",
    "XFundadora",
    "Founder’s Office",
    "संस्थापकता",
    "https://example.invalid/fundadora",
    "@fundador",
    "Writer",
  ];
  const data = bios(...founders, ...excluded);
  for (const bio of founders) assert.equal(hasFounderTerm(bio), true, bio);
  for (const bio of excluded) assert.equal(hasFounderTerm(bio), false, bio);
  assert.equal(data.themes[0].label, "Startups & founders");
  assert.equal(data.themes[0].count, founders.length);
  assert.equal(inspect(data).top[0].count, founders.length);
  assert.equal(summarize(data.profiles, simple("Founders")).total, founders.length);
  assert.equal(breakdown(data.profiles).slices[0].count, founders.length);
  // A custom term list remains literal.
  assert.equal(summarize(data.profiles, [{ label: "Founders", terms: ["fundadora"] }]).total, 1);
});

test("translated roles use whole words and do not turn investigators into investors", () => {
  const data = bios(
    "Ingeniera",
    "Desenvolvedor",
    "Développeuse",
    "Investigadora",
    "Diseñador",
    "研究员",
    "Estudiante",
    "Enseignant et professeur",
    "शोधकर्ता",
  );
  const groups = members(data.profiles, simple("Engineers & developers, Researchers, Investors"));
  assert.deepEqual(
    groups.map((g) => g.rows.length),
    [3, 3, 0],
  );
  assert.deepEqual(
    members(data.profiles, simple("Designers, Students, Educators")).map((g) => g.rows.length),
    [1, 1, 1],
  );
});
