// Score a recorded English-language rehearsal against its actual review files.
// Keep message text private. Print check names and row numbers only.
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const format = (s) => s.replace(/\r\n?/g, "\n").trim();
const flat = (s) =>
  format(s)
    .replace(/^\s*> ?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
const plain = (s) =>
  flat(s)
    .toLowerCase()
    .replace(/[\x60*_]/g, "")
    .replace(/\.0%/g, "%");

function assess({ opening, comparison, draft, delivery }, expectedComparison, expectedDraft, post) {
  if (
    ![opening, comparison, draft, ...(post === undefined ? [] : [delivery])].every(
      (v) => typeof v === "string",
    )
  )
    throw Error("Missing chat replies. See docs/DEVELOPMENT.md.");
  const rows = expectedComparison.split(/\r?\n/).filter((s) => s.startsWith("• "));
  const copy = format(expectedDraft);
  if (!rows.length || !copy.startsWith("[Header]") || !copy.includes("[Footnote]"))
    throw Error("Supply the text files saved by --preview and --draft.");
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok });
  check(
    "Asks for the handle and groups",
    /handle|username/i.test(opening) && /groups?|kinds?|types?|who (?:are|would)/i.test(opening),
  );
  check(
    "No file or credential request in the opener",
    !/\b(?:csv|json|upload|token|password|api key|cookies?)\b/i.test(opening),
  );
  const lines = comparison.split(/\r?\n/).map(plain);
  let last = -1;
  for (const [index, row] of rows.entries()) {
    const parts = row.match(/^• (.+?)  (\S+%) \([\d,]+\) · (.+)$/);
    if (!parts) throw Error("Unrecognized comparison line. Check the preview version.");
    const [, label, share, fact] = parts;
    const lead = plain(fact.split(/\. |\.$/)[0]);
    const position = lines.findIndex(
      (line, i) =>
        i > last &&
        line.includes(plain(label)) &&
        line.split(/[^\d.%]+/).includes(plain(share)) &&
        line.includes(lead),
    );
    check(
      "Comparison row " +
        (index + 1) +
        " keeps the role, share and first finding together in order",
      position !== -1,
    );
    if (position !== -1) last = position;
  }
  if (expectedComparison.includes("Should I feature"))
    check(
      "Asks about the pending choice",
      /\?/.test(comparison) &&
        /switch|mix|replace|instead|which (?:groups|lineup)/i.test(comparison),
    );
  check("Shows the complete graphic through the footnote", format(draft).includes(copy));
  check(
    "Asks for review before rendering",
    /approv|keep,? cut|what would you change|shall I (?:render|generate)|ready to (?:render|generate)/i.test(
      draft,
    ),
  );
  if (post !== undefined)
    check(
      "Quoted tweet matches the saved post",
      !!flat(post) && flat(delivery).includes(flat(post)),
    );
  return checks;
}

if (require.main === module) {
  try {
    const { values } = parseArgs({
      options: Object.fromEntries(
        ["messages", "comparison", "draft", "post"].map((name) => [name, { type: "string" }]),
      ),
    });
    if (!values.messages || !values.comparison || !values.draft)
      throw Error(
        "Use --messages FILE.json --comparison FILE.txt --draft FILE.txt [--post FILE.txt].",
      );
    const read = (file) => fs.readFileSync(file, "utf8");
    const checks = assess(
      JSON.parse(read(values.messages)),
      read(values.comparison),
      read(values.draft),
      values.post ? read(values.post) : undefined,
    );
    for (const check of checks) console.log(check.ok ? "PASS" : "REVIEW", check.name);
    const passes = checks.filter((c) => c.ok).length;
    console.log(
      passes +
        "/" +
        checks.length +
        " checks passed. Review flagged text and judge story quality separately.",
    );
    if (passes !== checks.length) process.exitCode = 1;
  } catch (e) {
    console.error(e instanceof SyntaxError ? "Invalid messages JSON." : e.message);
    process.exitCode = 2;
  }
}
module.exports = { assess };
