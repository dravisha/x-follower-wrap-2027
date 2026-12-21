// CLI guidance only. Keep these diagnostics out of every review snapshot.
const { review } = require("../editorial");
const { plan } = require("../story");

function editorialNotes(model) {
  const { issues, coverage } = review(model);
  const story = plan(model);
  const lines = ["Private editorial review"];
  if (coverage.length)
    lines.push(
      coverage.map((item) => item.group + " · " + item.basis.replaceAll("-", " ")).join("   /   "),
    );
  for (const issue of issues) {
    lines.push([issue.group, issue.message, issue.action].filter(Boolean).join("  "));
  }
  if (issues.length) {
    lines.push(
      "Resolve weak claims before sharing. Investigate other public candidates within the agreed scope, rerun this check and offer a supported swap if evidence is still missing.",
    );
  } else if (!story.headline) {
    lines.push(
      "This is a bio summary. Check for a specific project, release or result before choosing a headline.",
    );
  } else {
    lines.push("Suggested lead · " + story.headline);
    lines.push(
      "Check the sources and dates yourself. Would someone outside this group understand why it matters?",
    );
  }
  return lines.join("\n");
}

module.exports = { editorialNotes };
