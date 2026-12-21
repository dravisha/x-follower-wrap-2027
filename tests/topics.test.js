const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { analyze } = require("../analysis");
const { summarize } = require("../focus");
const { discover } = require("../topics");

const rows = (bio, n) => Array.from({ length: n }, () => ({ bio }));

test("each deduplicated bio contributes at most once per topic across spellings", () => {
  const profiles = analyze([
    "id,bio\n1,Open source and open-source tools\n2,Ｏｐｅｎ—ｓｏｕｒｃｅ\n3,opensource and robotics",
    "id,bio\n3,robotics\n4,Robotics and robots\n5,Robot\n6,Robotics\n7,",
  ]).profiles;
  assert.deepEqual(discover(profiles), [
    { label: "Robotics", count: 4 },
    { label: "Open source", count: 3 },
  ]);
});

test("skip selected terms and reviewed subjects, including aliases, while keeping distinct topics", () => {
  const profiles = rows(
    "Climate researcher studying weather and writing sci-fi about robots. Jazz.",
    6,
  );
  const focus = [{ label: "Researchers", terms: ["researcher", "weather"] }];
  const stories = [
    { field: "Climate", fact: "A science fiction collection won a prize." },
    { title: "Robotics today" },
  ];
  const expected = [{ label: "Jazz", count: 6 }];
  assert.deepEqual(discover(profiles, focus, stories), expected);
  assert.deepEqual(discover(profiles, summarize(profiles, focus), stories), expected);
  assert.deepEqual(discover(profiles, [{ label: "Jazz" }], stories), [
    { label: "Weather", count: 6 },
  ]);
});

test("only fixed subjects appear, never filler, names, links, emails, partial words or handles", () => {
  const profiles = rows(
    "Building, learning, engineering. UnlistedPhrase. @climate chess@example.invalid https://host.invalid/robotics news.invalid/jazz xJazz Jazz123 jazz_artist éjazz 𐐀chess",
    20,
  );
  profiles.forEach((p) => Object.assign(p, { name: "Climate", handle: "robotics" }));
  assert.deepEqual(discover(profiles), []);
  assert.deepEqual(
    discover(rows("Open @account source, science https://site.invalid fiction", 5)),
    [],
  );
  assert.deepEqual(discover([]), []);
});

test("topics need independent public support and at least half a percent of nonempty bios", () => {
  const profiles = [...rows("Chess", 2), { bio: "Chess", protected: true }];
  assert.deepEqual(discover(profiles), []);
  profiles.push({ bio: "Chess" });
  const aggregate = [{ label: "Chess", count: 4 }];
  assert.deepEqual(discover(profiles), aggregate);
  const sparse = [...profiles, ...rows("Independent", 796), ...rows("", 40)];
  assert.deepEqual(discover(sparse), aggregate);
  sparse.push({ bio: "Independent" });
  assert.deepEqual(discover(sparse), []);
});

test("sort by distinct bios, stable alphabetical ties with a five-subject limit in Node and the browser", () => {
  const profiles = [
    ...rows("Tennis, cycling and soccer.", 5),
    ...rows("Poetry and documentaries", 4),
    ...rows("Climate", 3),
  ];
  const expected = [
    { label: "Cycling", count: 5 },
    { label: "Soccer", count: 5 },
    { label: "Tennis", count: 5 },
    { label: "Documentaries", count: 4 },
    { label: "Poetry", count: 4 },
  ];
  assert.deepEqual(discover(profiles), expected);
  const sandbox = vm.createContext({});
  for (const module of ["analysis", "topics"])
    vm.runInContext(fs.readFileSync(require.resolve("../" + module), "utf8"), sandbox);
  const result = sandbox.WrapTopics.discover([...profiles].reverse());
  assert.deepEqual(JSON.parse(JSON.stringify(result)), expected);
});
