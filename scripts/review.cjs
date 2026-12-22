const fs = require("node:fs");
const path = require("node:path");
const { num, percent } = require("../model");

// Keep each discovery attached to its share, including on the first turn
// where the user has not yet agreed on which groups to feature.
function comparison(m, choice, pending, leads = [], autoChosen = false) {
  const lines = [
    (m.demo ? "Fictional demo · " : "") +
      [
        num(m.total) + (m.total === 1 ? " profile" : " profiles"),
        num(m.withBio) + (m.withBio === 1 ? " nonempty bio" : " nonempty bios"),
        num(m.duplicates) + (m.duplicates === 1 ? " duplicate" : " duplicates"),
        num(m.skipped) + " skipped",
      ].join(" · "),
    "Shares use nonempty bios. Groups can overlap. Matches reflect bio wording.",
  ];
  function show(title, groups) {
    if (!groups.length) return;
    lines.push("", title);
    for (const g of groups) {
      lines.push(
        "• " +
          g.label +
          "  " +
          percent(g.count, m.withBio) +
          " (" +
          num(g.count) +
          ") · " +
          g.insight,
      );
    }
  }
  show(
    autoChosen ? "Largest follower profile groups found" : "Follower profile groups you chose",
    choice.selected,
  );
  if (
    (pending || (choice.selected.every((g) => !g.count) && choice.selected.length)) &&
    choice.different
  )
    show(
      "Other follower profiles that ranked higher",
      choice.top.filter((g) => !choice.selected.includes(g)),
    );
  else if (!choice.selected.length) show("Largest follower profile groups found", choice.top);
  // Keep account handles and the underlying evidence in the private shortlist.
  const candidates = leads.filter((r) => r.current >= 3 && !r.label.startsWith("@")).slice(0, 3);
  if (candidates.length) {
    lines.push("", "Workplace leads from public bios · Check the matches before publishing");
    for (const r of candidates)
      lines.push(
        r.label +
          " · " +
          num(r.current) +
          " describe a current role · " +
          num(r.mentions) +
          " mention the name",
      );
  } else if (leads.length) {
    lines.push(
      "",
      "Repeated names or handles found. Review the private workplace shortlist for possible affiliations.",
    );
  }
  if (pending) lines.push("", choice.reason, choice.question);
  return lines.join("\n") + "\n";
}

function imageText(sections) {
  return (
    sections.map(({ label, rows }) => "[" + label + "]\n" + rows.join("\n")).join("\n\n") + "\n"
  );
}

// A readable snapshot allows the agent to link exactly what it presented.
// Keep private research notes and editorial suggestions out of the snapshot.
function reviewFile(file, content, verify = false) {
  if (!file) return;
  if (!file.endsWith(".txt")) throw Error("Use a .txt path for --review-file.");
  if (fs.existsSync(file)) {
    const stat = fs.lstatSync(file);
    if (
      stat.isFile() &&
      stat.size === Buffer.byteLength(content) &&
      fs.readFileSync(file, "utf8") === content
    )
      return;
    throw Error(
      verify
        ? "The infographic differs from the reviewed text. Show a new --draft and get approval before rendering."
        : "Review file already exists. Use a new .txt filename for this revision.",
    );
  }
  if (verify)
    throw Error("Missing reviewed text. Run --draft with --review-file before rendering.");
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, content, { mode: 0o600, flag: "wx" });
}

module.exports = { comparison, imageText, reviewFile };
