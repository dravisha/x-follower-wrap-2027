// A pie needs a partition. These role-based fields are independent of the
// user's chosen (potentially overlapping) groups and never include empty bios.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const fields = [
    ["Engineering", "engineers", "developers"],
    ["Founders", "founders"],
    ["Investing", "investors"],
    ["Marketing", "marketers"],
    ["Writing", "writers"],
    ["Research", "researchers"],
    ["Acting", "actors"],
    ["Education", "educators"],
    ["Students", "students"],
    ["Design", "designers"],
    ["Visual arts", "artists", "photographers"],
    ["Media", "creators", "journalists"],
    ["Sports", "athletes"],
    ["Music", "musicians"],
  ];
  // A broad discipline or a plural audience ("tools for writers") is weaker
  // evidence than an individual role. Reuse the existing office and student
  // exclusions, word boundaries, and removal of handles and links.
  const groups = fields.map(([label, ...roles]) => ({
    label,
    terms: roles
      .flatMap((role) => Focus.common[role])
      .filter(
        (term) =>
          !/^(?:engineering|ux|ui|product design|marketing|gtm|go[ -]to[ -]market|demand gen(?:eration)?|mercadotecnia|मार्केटिंग)$/i.test(
            term,
          ) && !/(?:ers|ors|ists|students|actresses|vcs|devs|fundador[ea]s)$/i.test(term),
      ),
  }));

  function breakdown(profiles) {
    const bios = profiles.filter((p) => p.bio?.trim()).map(({ bio }) => ({ bio }));
    const assignment = new Map();
    const multiple = "Multiple fields";
    for (let i = 0; i < groups.length; i += 3) {
      for (const { label, rows } of Focus.members(bios, groups.slice(i, i + 3))) {
        for (const { p } of rows) assignment.set(p, assignment.has(p) ? multiple : label);
      }
    }

    const total = assignment.size;
    const counts = new Map();
    for (const field of assignment.values()) counts.set(field, (counts.get(field) || 0) + 1);
    const descending = (a, b) => b.count - a.count;
    const ranked = fields
      .map(([label]) => ({ label, count: counts.get(label) || 0 }))
      .filter((item) => item.count)
      .sort(descending);
    const slices = ranked.slice(0, 4);
    const other = ranked.slice(4).reduce((sum, item) => sum + item.count, 0);
    if (other) slices.push({ label: "Other", count: other });
    if (counts.has(multiple)) slices.push({ label: multiple, count: counts.get(multiple) });
    slices.sort(descending);

    // Aggregated catch-all buckets never count toward the four-field minimum.
    const diverse =
      total >= 60 &&
      total >= bios.length * 0.2 &&
      ranked.length >= 4 &&
      ranked[3].count >= Math.max(5, total * 0.05) &&
      slices[0].count <= (2 * total) / 3;
    return { total, unknown: bios.length - total, slices, diverse };
  }

  if (typeof module !== "undefined") module.exports = { breakdown };
  else globalThis.WrapFields = { breakdown };
})();
