const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../analysis");
const { simple } = require("../focus");
const { build } = require("../model");
const { comparable } = require("../credits");

const profiles = analyze([
  JSON.stringify([
    { user_id: "1", handle: "cast_a", bio: "Voice actor" },
    { user_id: "2", handle: "cast_b", bio: "Actor, singer" },
    { user_id: "3", handle: "research_a", bio: "Research scientist" },
    { user_id: "4", handle: "creator_a", bio: "Songwriter" },
    { user_id: "5", handle: "hidden_a", bio: "Actor", protected: true },
    { user_id: "6", handle: "reused", bio: "Actor" },
    { user_id: "7", handle: "reused", bio: "Musician" },
    { user_id: "8", handle: "invest_a", bio: "Investor" },
  ]),
]);
const source = "https://records.invalid/ledger";
const roleSource = "https://credits.invalid/catalogue";
const base = { year: 2023, asOf: "2024-06-30", source, roleSource };
const film = {
  ...base,
  kind: "film",
  group: "Actors",
  handle: "cast_a",
  title: "Sky Key",
  context: "Voice actor",
  grossUSD: 14000000,
};
const song = {
  ...base,
  kind: "song",
  group: "Musicians",
  handle: "creator_a",
  title: "My Bicycle",
  context: "Lark singles",
  peak: 3,
};
const paper = {
  ...base,
  kind: "paper",
  group: "Researchers",
  handle: "research_a",
  title: "Time on a Reef",
  context: "Aquatic Review",
  citations: 73,
  index: "AquaIndex",
};
function wrap(works, options = {}, demo = true) {
  return build(profiles, {
    demo,
    highlights: { focus: simple("Actors, Researchers, Musicians"), works, ...options },
  });
}

test("reviewed work covers just its selected group and exposes no source or account", () => {
  const m = wrap([film, song, paper]);
  assert.deepEqual(m.needsResearch, []);
  assert.deepEqual(
    m.works.map((w) => w.metric),
    ["$14M", "No. 3", "73 citations"],
  );
  assert.equal(comparable(m.works), false);
  assert.equal(comparable([m.works[0]]), false);
  assert.doesNotMatch(JSON.stringify(m), /cast_a|creator_a|research_a|\.invalid/);
  assert.deepEqual(wrap([film]).needsResearch, ["Researchers", "Musicians"]);
  assert.deepEqual(wrap(undefined).works, []);
  assert.deepEqual(m.organizationGroups, []);
  const teams = [{ roleSource, key: "nvidia", handle: "research_a" }];
  assert.deepEqual(wrap([film], { teams }).organizationGroups, ["Researchers"]);
  teams[0].handle = "invest_a";
  assert.deepEqual(wrap([film], { teams }).organizationGroups, []);
});

test("only distinct works with a matching public contributor, group and both references can appear", () => {
  for (const patch of [
    { group: "Musicians" },
    { group: undefined },
    { handle: "missing" },
    { handle: "hidden_a" },
    { handle: "reused" },
    { roleSource: "" },
    { source: "http://test.invalid/page" },
    { source: "https://username:password@test.invalid" },
    { source: undefined },
    { asOf: "2024-02-30" },
    { asOf: "2999-01-01" },
    { asOf: "2024" },
    { year: 2025 },
    { year: "2023" },
    { kind: "unknown" },
    { title: "" },
    { title: "http://hidden.test" },
    { title: "a\nlink" },
    { title: "x".repeat(65) },
    { context: "@cast_a" },
    { context: "x".repeat(39) },
    { title: "＠cast_a" },
    { context: "Hidden\u202ename" },
    { grossUSD: -1 },
    { grossUSD: "123" },
    { grossUSD: 1.5 },
    { grossUSD: null },
    { grossUSD: 1e20 },
    { citations: 100 },
  ])
    assert.throws(() => wrap([{ ...film, ...patch }]), /Works row 1/);
  assert.throws(() => wrap([film], { focus: undefined }), /group/);
  assert.throws(() => wrap([film], {}, false), /fictional/);
  assert.throws(
    () => wrap([film, { ...film, handle: "cast_b", title: "  ＳＫＹ    key " }]),
    /once/,
  );
  for (const list of [null, {}, Array(13).fill(film)]) assert.throws(() => wrap(list), /twelve/);
});

test("filmography uses worldwide gross only for complete comparable data", () => {
  const newest = { ...film, title: "Night Bloom", year: 2024, grossUSD: 1000000 };
  const highest = { ...film, title: "Fathoms", year: 2022, grossUSD: 300000000 };
  const all = wrap([film, newest, highest]).works;
  assert.ok(comparable(all));
  assert.deepEqual(
    all.map((w) => w.metric),
    ["$300M", "$14M", "$1M"],
  );
  for (const patch of [{ grossUSD: undefined }, { asOf: "2024-01-11" }]) {
    const unranked = wrap([highest, { ...newest, ...patch }]).works;
    assert.equal(comparable(unranked), false);
    assert.equal(unranked[0].title, "Night Bloom");
  }
  const [credit] = wrap([{ ...film, grossUSD: undefined }]).works;
  assert.equal(credit.metric, "");
  assert.equal(credit.value, null);
});

test("a lower chart peak wins only on the same chart at the same cutoff", () => {
  const hit = { ...song, title: "Turning", peak: 1, year: 2022 };
  const list = wrap([song, hit]).works;
  assert.ok(comparable(list));
  assert.equal(list[0].metric, "No. 1");
  const other = wrap([hit, { ...song, context: "Harbor Music" }]).works;
  assert.equal(comparable(other), false);
  assert.equal(other[0].metric, "No. 3");
  for (const peak of [undefined, null, 0, -2, 2.5])
    assert.throws(() => wrap([{ ...song, peak }]), /peak/);
});

test("citation counts distinguish zero from missing and require the same dated index to rank", () => {
  const newer = { ...paper, title: "High Tide", year: 2024, citations: 0 };
  const older = { ...paper, title: "Before the Rain", year: 2022, citations: 1 };
  const list = wrap([newer, older, paper]).works;
  assert.ok(comparable(list));
  assert.deepEqual(
    list.map((w) => w.metric),
    ["73 citations", "1 citation", "0 citations"],
  );
  for (const patch of [
    { index: "Other" },
    { asOf: "2024-06-02" },
    { citations: undefined, index: undefined },
  ]) {
    const mixed = wrap([paper, { ...newer, ...patch }]).works;
    assert.equal(comparable(mixed), false);
    assert.equal(mixed[0].title, "High Tide");
  }
  for (const patch of [
    { index: "" },
    { citations: -1 },
    { citations: undefined },
    { index: undefined },
  ])
    assert.throws(() => wrap([{ ...paper, ...patch }]), /index|citations/);
});

test("matching facts need one unique work for the same handle, group and source", () => {
  const fact = "A voice actor appeared in a festival premiere";
  const milestone = {
    group: film.group,
    field: "Film",
    fact,
    source,
    roleSource,
    handle: "@CAST_A",
  };
  const linked = (works, patch = {}) =>
    wrap(works, { milestones: [{ ...milestone, ...patch }] }).works.map((w) => w.relatedFact);
  assert.deepEqual(linked([film]), [fact]);
  const repeated = wrap([film], { milestones: [milestone, { ...milestone, handle: "cast_b" }] });
  assert.equal(repeated.works[0].relatedFact, undefined);
  assert.deepEqual(linked([film], { handle: "cast_b" }), [undefined]);
  assert.deepEqual(linked([film], { source: "https://records.invalid/elsewhere" }), [undefined]);
  assert.deepEqual(linked([film], { group: undefined }), [undefined]);
  assert.deepEqual(linked([film, { ...film, title: "Another role" }]), [undefined, undefined]);
  assert.deepEqual(linked([film, { ...film, title: "Someone else's film", handle: "cast_b" }]), [
    fact,
    undefined,
  ]);
});

test("a crowded research section leaves room for a film and a song in the short list", () => {
  const studies = Array.from({ length: 6 }, (_, i) => ({
    ...paper,
    title: "Study " + i,
    citations: 300 - i,
  }));
  const m = wrap([...studies, film, song]);
  const page = JSON.stringify(require("../report").sheets(m));
  assert.match(page, /Sky Key/);
  assert.match(page, /My Bicycle/);
  assert.match(page, /Study 0/);
  assert.match(page, /Showing 5 of 8/);
  const short = require("../model").caption(m);
  for (const expected of ["Sky Key", "My Bicycle", "Study 0"]) assert.ok(short.includes(expected));
});

test("a related award does not replace a chart title and position in the tweet", () => {
  const m = wrap([song], {
    milestones: [
      {
        handle: song.handle,
        source,
        roleSource,
        field: "Songwriting",
        group: song.group,
        fact: "The track won a national songwriting prize",
      },
    ],
  });
  assert.ok(m.works[0].relatedFact);
  assert.match(require("../model").caption(m), /My Bicycle . Lark singles . Peak No. 3/);
});

test("a film can share the poster with company funding and affiliations", () => {
  const m = build(profiles, {
    demo: true,
    highlights: {
      focus: simple("Actors, Researchers, Investors"),
      works: [film],
      founders: [
        {
          company: "Sky",
          space: "Storage",
          fundingUSD: 5e6,
          source,
          roleSource,
          asOf: film.asOf,
          handle: "invest_a",
        },
      ],
      teams: [{ roleSource, key: "nvidia", handle: "research_a" }],
    },
  });
  const copy = JSON.stringify(require("../render").infographicDraft(m));
  for (const expected of ["Sky Key", "$5M", "NVIDIA"]) assert.ok(copy.includes(expected));
  const { plan } = require("../story");
  const covered = { ...m, organizationGroups: ["Actors", "Researchers", "Investors"] };
  assert.match(plan(covered).headline, /raised \$5M/);
  assert.equal(plan({ ...covered, lead: "Actors" }).headline, "Sky Key");
});

test("a year in a ranked title cannot hide the measurement date", () => {
  const m = wrap([
    { ...film, title: "Spring 2024" },
    { ...film, title: "Spring 2023", grossUSD: 5e6 },
  ]);
  const copy = JSON.stringify(require("../render").infographicDraft(m));
  assert.match(copy, /Spring 2024/);
  assert.match(copy, /30 Jun 2024/);
});

test("a single screen credit retains follower context, year and a single copy of any award", () => {
  const { caption, fullPost } = require("../model");
  const unmeasured = { ...film, grossUSD: undefined };
  const fact = "An actor starred in a festival premiere";
  for (const milestones of [
    [],
    [{ handle: film.handle, field: "Film", group: film.group, source, roleSource, fact }],
  ]) {
    const m = wrap([unmeasured], { milestones });
    for (const copy of [caption(m), fullPost(m)]) {
      assert.match(copy, /follower/i);
      assert.match(copy, /Sky Key/);
      assert.match(copy, /2023/);
      assert.equal(copy.split(fact).length - 1, milestones.length);
    }
  }
});
