// Compare like-for-like role matches before choosing the groups to illustrate.
(function () {
  "use strict";
  const Focus = typeof module !== "undefined" ? require("./focus") : globalThis.WrapFocus;
  const { percent, num } =
    typeof module !== "undefined" ? require("./model") : globalThis.WrapModel;
  const bySize = (a, b) => b.rows.length - a.rows.length;
  const key = (s) => s.trim().toLowerCase().replace(/s$/, "");

  function equivalent(group, candidate) {
    // Preserve the user's definition of a built-in role, even if narrower.
    if (key(group.label) === key(candidate.label)) return true;
    const aliases = new Set(candidate.terms.map(key));
    if (group.terms.every((term) => aliases.has(key(term)))) return true;
    // members() keeps input order. Compare identities, not just group sizes.
    return (
      group.rows.length === candidate.rows.length &&
      group.rows.every(({ p }, i) => p === candidate.rows[i].p)
    );
  }

  function inspect({ profiles, withBio }, focus) {
    if (!withBio) throw Error("No bios found. Choose a profile export with descriptions.");
    const selected = focus == null ? [] : Focus.members(profiles, focus).sort(bySize);
    const pool = [...selected];
    const roles = Object.entries(Focus.common).map(([name, terms]) => ({
      label: name[0].toUpperCase() + name.slice(1),
      terms,
    }));
    for (let i = 0; i < roles.length; i += 3) {
      for (const role of Focus.members(profiles, roles.slice(i, i + 3))) {
        if (role.rows.length && !pool.some((g) => equivalent(g, role))) pool.push(role);
      }
    }
    // Stable sort favors the original choices on ties, even at the cutoff.
    const top = pool.sort(bySize).slice(0, selected.length || 3);
    const promoted = selected.length && top.find((g) => !selected.includes(g));
    const narrowedStudents = selected.some((g) => g.narrowedStudents);
    const reasons = [];
    if (narrowedStudents)
      reasons.push(
        "The Students group requires terms such as “student” or “undergrad”. General mentions of learning or exploring don’t count.",
      );
    if (promoted) {
      const last = selected.at(-1);
      const share = (g) => percent(g.rows.length, withBio);
      const close = share(promoted) === share(last);
      const describe = (g) =>
        g.label + " (" + share(g) + (close ? ", " + num(g.rows.length) + " total" : "") + ")";
      reasons.push(describe(promoted) + " matched more bios than " + describe(last) + ".");
    }
    const entry = ({ label, rows, definition }) => ({ label, count: rows.length, definition });
    const result = {
      selected: selected.map(entry),
      top: top.map(entry),
      required: Boolean(promoted) || narrowedStudents,
      different: Boolean(promoted),
      narrowedStudents,
      reason: reasons.join(" "),
    };
    // Reviewed evidence may contain private identifiers. Keep it available only
    // for local generation and out of serialized previews and object spreads.
    Object.defineProperty(result, "topFocus", {
      value: top.map(({ label, terms, details }) =>
        details.length ? { label, terms, details } : { label, terms },
      ),
    });
    return result;
  }

  if (typeof module !== "undefined") module.exports = { inspect };
  else globalThis.WrapChoice = { inspect };
})();
