const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

test("research candidates use the same founder and company filters as the graphic", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shortlist-test-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const input = path.join(dir, "followers.json");
  const out = path.join(dir, "candidates.json");
  fs.writeFileSync(
    input,
    JSON.stringify([
      { handle: "sample1", bio: "Founder’s office • art@amazon.invalid" },
      { handle: "sample2", bio: "Founder’s office, now co-founder. Formerly @NVIDIA" },
      { handle: "sample3", bio: "https://example.invalid/ibm/founded" },
      { handle: "sample4", bio: "Founder at OpenAI", protected: true },
      { handle: "sample5", bio: "Writer and partner at seed firm" },
    ]),
  );
  execFileSync(process.execPath, [
    path.join(__dirname, "..", "scripts", "shortlist.cjs"),
    "--input",
    input,
    "--out",
    out,
  ]);
  const result = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.deepEqual(
    result.founders.map((x) => x.handle),
    ["sample2"],
  );
  assert.deepEqual(
    result.teams.map((x) => x.handle),
    ["sample2"],
  );
  assert.deepEqual(
    result.investors.map((x) => x.handle),
    ["sample5"],
  );
});

function shortlist(t, profiles, focus) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "research-test-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const input = path.join(dir, "profiles.json");
  const out = path.join(dir, "candidates.json");
  fs.writeFileSync(input, JSON.stringify(profiles));
  const args = [path.join(__dirname, "../scripts/shortlist.cjs"), "--input", input, "--out", out];
  if (focus) {
    const highlights = path.join(dir, "focus.json");
    fs.writeFileSync(highlights, JSON.stringify({ focus }));
    args.push("--highlights", highlights);
  }
  const stdout = execFileSync(process.execPath, args, { encoding: "utf8" });
  if (process.platform !== "win32") assert.equal(fs.statSync(out).mode & 0o777, 0o600);
  return { stdout, data: JSON.parse(fs.readFileSync(out, "utf8")) };
}

test("custom queues prioritize outcomes and preserve all matches alongside other fields", (t) => {
  const { stdout, data } = shortlist(
    t,
    [
      { handle: "person1", bio: "Founder. 10 million followers" },
      { handle: "person2", bio: "Founder at SampleCo. Raised a Series A." },
      { handle: "person3", bio: "Author of a novel. Pulitzer Prize winner" },
      { handle: "person4", bio: "Cinematographer, Sundance credits" },
      { handle: "person5", bio: "Olympian and team captain" },
      { handle: "person6", bio: "Scientist with three patents" },
      { handle: "person7", bio: "Grammy winner" },
      { handle: "person8", bio: "Engineer, shipped a browser" },
      { handle: "person9", bio: "Author, host of a podcast and photographer" },
      { handle: "person10", bio: "Writer with a private byline", protected: true },
      { handle: "person11", bio: "Founder’s office @author https://sample.test/actor" },
      { handle: "person12", bio: "Aspiring Olympian" },
      { name: "No handle", bio: "Oscar-winning actor" },
    ],
    [{ label: "Private custom queue", terms: ["founder"] }],
  );
  assert.deepEqual(
    data["Private custom queue"].map((r) => r.handle),
    ["person2", "person1"],
  );
  const leads = data.crossIndustryResearchLeads;
  for (const name of [
    "Books and journalism",
    "Film and television",
    "Sports",
    "Science and education",
    "Awards and honors",
    "Technology and design",
    "Founders and executives",
  ])
    assert.ok(leads[name]?.length, name);
  const entries = Object.values(leads).flat();
  assert.equal(new Set(entries.map((i) => i.handle)).size, entries.length);
  assert.ok(entries.every((i) => i.verify && i.bio && i.handle));
  assert.doesNotMatch(JSON.stringify(data), /person1[012]|No handle/);
  assert.doesNotMatch(stdout, /person|Private custom queue|SampleCo|Sundance|captain|patents/);
  assert.match(stdout, /unverified/);
});

test("discovery caps each field without dropping matches from the full role queue", (t) => {
  const profiles = Array.from({ length: 60 }, (_, i) => ({
    handle: "candidate" + i,
    bio: i === 59 ? "Founder of Launch Co. Raised seed funding." : "Founder at Early Co.",
  }));
  profiles.push({ handle: "musician", bio: "Composer of a film soundtrack" });
  const { data } = shortlist(t, profiles);
  assert.equal(data.founders.length, 60);
  const leads = data.crossIndustryResearchLeads;
  assert.equal(leads["Founders and executives"].length, 4);
  assert.equal(leads["Founders and executives"][0].handle, "candidate59");
  assert.equal(leads.Music[0].handle, "musician");
});

test("a research publication is a verification lead even without popularity data", (t) => {
  const { data } = shortlist(
    t,
    [
      { handle: "research1", bio: "Researcher. 1M subscribers" },
      { handle: "research2", bio: "Researcher and co-author of a NeurIPS paper" },
    ],
    [{ label: "Researchers", terms: ["researcher"] }],
  );
  assert.deepEqual(
    data.Researchers.map((item) => item.handle),
    ["research2", "research1"],
  );
  const [lead] = data.crossIndustryResearchLeads["Science and education"];
  assert.equal(lead.handle, "research2");
  assert.match(lead.verify, /author lists in official proceedings/);
});

test("two account IDs for one handle stay out of research queues", (t) => {
  const { data } = shortlist(t, [
    { user_id: "101", screen_name: "same", bio: "Founder raised seed funding" },
    { user_id: "201", screen_name: "SAME", bio: "Actor", protected: true },
  ]);
  assert.equal(data.founders.length, 0);
  assert.deepEqual(data.crossIndustryResearchLeads, {});
});
