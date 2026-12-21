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
