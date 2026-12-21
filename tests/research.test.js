const test = require("node:test");
const assert = require("node:assert/strict");
const { build, caption, fullPost } = require("../model");
const { analyze } = require("../analysis");
const { data, highlights } = require("../examples/demo");
const snapshot = analyze([data]);
const sample = {
  handle: "demo_26",
  field: "Publishing",
  fact: "A novelist who won two national book prizes",
  roleSource: "https://example.org/authors",
  source: "https://example.org/award",
};
const wrap = (extra) => build(snapshot, { demo: true, highlights: extra });

test("industry highlights expose only approved copy and require distinct public matches with evidence", () => {
  const m = wrap({ milestones: [sample] });
  for (const copy of [JSON.stringify(m), caption(m), fullPost(m)]) {
    assert.ok(copy.includes(sample.fact));
    assert.doesNotMatch(copy, /demo_26|example\.org/);
  }
  for (const patch of [
    { handle: "missing" },
    { roleSource: "" },
    { source: "" },
    { field: "@username" },
    { fact: "https://example.org" },
    { fact: "x".repeat(65) },
  ])
    assert.throws(() => wrap({ milestones: [{ ...sample, ...patch }] }));
  assert.throws(() => wrap({ milestones: [sample, sample] }));
  const data = structuredClone(snapshot);
  data.profiles[25].protected = true;
  assert.throws(() => build(data, { demo: true, highlights: { milestones: [sample] } }));
});

test("all-company total includes the top five once while the ranking stays at five", () => {
  const extra = structuredClone(highlights);
  extra.founders.push({
    ...extra.founders[0],
    company: "Another",
    handle: "demo_20",
    fundingUSD: 25_000_000,
    minimum: true,
  });
  const m = wrap(extra);
  assert.equal(m.companyCount, 6);
  assert.equal(m.raisedAll, "$1.82B+");
  assert.equal(m.raised, "$1.8B");
  assert.equal(m.founders.length, 5);
  for (const copy of [caption(m), fullPost(m)])
    assert.match(copy, /6 companies.*\$1\.82B\+ in total, including \$1\.8B for the top five/);
});

test("every reviewed story maps to the right public follower and group", () => {
  const focus = [
    { label: "Writers", terms: ["writer"] },
    { label: "Engineers", terms: ["engineer"] },
  ];
  const m = wrap({ focus, milestones: [{ ...sample, group: "Writers" }] });
  assert.deepEqual(m.needsResearch, ["Engineers"]);
  assert.throws(
    () => wrap({ focus, milestones: [{ ...sample, group: "Engineers" }] }),
    /match a public follower/,
  );
  assert.throws(
    () => wrap({ focus, milestones: [{ ...sample, group: "Other" }] }),
    /match a public follower/,
  );
});

test("funding subtotals are nested and the top ten requires ten verified companies", () => {
  const list = Array.from({ length: 11 }, (_, i) => ({
    ...highlights.founders[0],
    handle: "demo_" + (i + 1),
    company: "Business " + i,
    fundingUSD: (i + 1) * 1000000,
  }));
  const m = wrap({ founders: list });
  assert.equal(m.raised, "$45M");
  assert.equal(m.raisedTen, "$65M");
  assert.equal(m.raisedAll, "$66M");
  assert.equal(m.nextFive.length, 5);
  assert.match(fullPost(m), /Top ten combined · \$65M/);
  assert.equal(wrap({ founders: list.slice(0, 9) }).raisedTen, null);
});

test("irrelevant frequencies stay out of the headline and comparison panels", () => {
  const people = Array.from({ length: 110 }, (_, i) => ({
    name: "Person " + i,
    bio: i < 42 ? "founder AI building founding" : "artist",
  }));
  const focus = [
    {
      label: "Founders",
      terms: ["founder"],
      details: [
        { label: "Mention AI", terms: ["ai"] },
        { label: "Name a past role", terms: ["building"] },
        { label: 'Say "founding"', terms: ["founding"] },
      ],
    },
  ];
  const m = build(analyze([JSON.stringify(people)]), { highlights: { focus } });
  assert.deepEqual(m.insights, []);
  assert.equal(m.focus.details.length, 3);
  assert.doesNotMatch(caption(m) + fullPost(m), /AI.*other bios|Name a past role|Say "founding"/);
});

test("editorial advice follows the evidence and never appears in a public draft", () => {
  const { qualityAdvice } = require("../model");
  const missing = wrap({ focus: [{ label: "Actors", terms: ["actor"] }] });
  assert.match(qualityAdvice(missing), /missing a verified highlight/);
  assert.doesNotMatch(qualityAdvice(missing), /Claude|GPT/);
  const verified = wrap({ milestones: [sample] });
  assert.match(qualityAdvice(verified), /GPT.*Claude Opus/);
  assert.match(qualityAdvice({ ...verified, skipped: 2 }), /coverage first/);
  assert.doesNotMatch(caption(verified) + fullPost(verified), /Claude Opus|higher-reasoning/);
});

test("a reused handle cannot transfer achievements between two account IDs", () => {
  const people = analyze([
    JSON.stringify([
      { user_id: "22", screen_name: "same", bio: "Founder" },
      { user_id: "33", screen_name: "SAME", bio: "Writer", protected: true },
    ]),
  ]);
  const focus = [{ label: "Writers", terms: ["writer"] }];
  const run = (highlights) => build(people, { highlights, demo: true });
  assert.throws(
    () => run({ focus, milestones: [{ ...sample, handle: "same", group: "Writers" }] }),
    /distinct public/,
  );
  assert.throws(
    () => run({ founders: [{ ...highlights.founders[0], handle: "same" }] }),
    /protected/,
  );
  assert.throws(
    () =>
      run({
        focus: [
          {
            label: "Founders",
            terms: ["founder"],
            details: [
              {
                label: "Award",
                evidence: [{ handle: "same", source: "https://awards.test/credits" }],
              },
            ],
          },
        ],
      }),
    /distinct public/,
  );
});
