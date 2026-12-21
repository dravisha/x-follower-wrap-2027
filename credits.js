// Convert private records for films, songs and papers into anonymous public rows.
// A human checks the sources. This module checks membership, scope and arithmetic.
(function () {
  "use strict";

  const types = {
    film: ["grossUSD"],
    song: ["peak"],
    paper: ["citations", "index"],
  };
  const common = [
    "kind",
    "group",
    "handle",
    "title",
    "year",
    "context",
    "asOf",
    "source",
    "roleSource",
  ];
  const key = (s) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

  // Never rank different kinds of work, missing measures, or different snapshots.
  // Chart positions compare within one chart. Citations compare within one index.
  function comparable(works) {
    if (works.length < 2) return false;
    const first = works[0];
    return works.every(
      (r) =>
        r.kind === first.kind &&
        r.asOf === first.asOf &&
        Number.isSafeInteger(r.value) &&
        (r.kind !== "song" || key(r.context) === key(first.context)) &&
        (r.kind !== "paper" || key(r.index) === key(first.index)),
    );
  }

  function review(list, { groups, credits, publicHandles, handle, evidence, check, money, demo }) {
    check(Array.isArray(list) && list.length <= 12, "Use up to twelve reviewed works.");
    const seen = new Set();
    const byKind = new Map();
    const links = new Map();

    for (const [i, entry] of list.entries()) {
      const line = "Works row " + (i + 1) + ". ";
      const valid = (condition, message) => check(condition, line + message);
      valid(
        typeof entry?.kind === "string" && Object.hasOwn(types, entry.kind),
        "Use film, song or paper.",
      );
      const { kind, group, year, asOf } = entry;
      valid(
        Object.keys(entry).every((k) => common.includes(k) || types[kind].includes(k)),
        "Unexpected field for this kind of work.",
      );
      const h = typeof entry.handle === "string" && handle(entry.handle).toLowerCase();
      const members = groups.find((g) => g.label === group);
      valid(
        publicHandles.has(h) && members?.rows.some(({ p }) => p.handle?.toLowerCase() === h),
        "Match a public follower in the selected group.",
      );
      for (const url of [entry.roleSource, entry.source]) {
        valid(
          typeof url === "string" && evidence(url),
          "Supply HTTPS sources for the credit and the work.",
        );
        valid(
          demo || !/(^|\.)(invalid|test|localhost|example)$/i.test(new URL(url).hostname),
          "Use real evidence or mark this exercise fictional.",
        );
      }

      function field(value, name, max) {
        valid(
          typeof value === "string" &&
            value.trim() &&
            value.length <= max &&
            !/[@\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|[a-z]+:\/\/|www\.|\bhttps?:/iu.test(
              value.normalize("NFKC"),
            ),
          "Use " + name + " of up to " + max + " characters without links, handles or line breaks.",
        );
        return value.trim();
      }
      const title = field(entry.title, "a title", 64);
      const context = field(entry.context, "a credit, chart or venue", 38);
      valid(
        typeof asOf === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(asOf) &&
          Date.parse(asOf) <= Date.now() &&
          new Date(asOf).toISOString().slice(0, 10) === asOf,
        "Supply a valid past or current asOf date (YYYY-MM-DD).",
      );
      valid(
        Number.isInteger(year) && year > 0 && year <= Number(asOf.slice(0, 4)),
        "Use a year no later than the evidence date.",
      );
      const id = [kind, year, key(title)].join("/");
      valid(!seen.has(id), "Count each work once.");
      seen.add(id);

      const amount = types[kind][0];
      const value = entry[amount];
      const row = { kind, group, title, year, context, asOf, metric: "", value: null };
      if (value !== undefined) {
        valid(
          Number.isSafeInteger(value) && value >= (kind === "paper" ? 0 : 1),
          "Use a whole " + amount + " within the supported range.",
        );
        row.value = value;
        if (kind === "film") row.metric = money(value);
        if (kind === "song") row.metric = "No. " + value;
        if (kind === "paper") {
          row.index = field(entry.index, "a citation index", 38);
          row.metric = value.toLocaleString("en-US") + (value === 1 ? " citation" : " citations");
        }
      } else {
        valid(kind !== "song", "Supply the peak position on the named chart.");
        valid(entry.index === undefined, "Supply a citation count with the citation index.");
      }

      // The same person can have multiple credits. Do not join records on
      // group, title or a shared chart/index URL alone.
      const credit = credits.find(
        (c) =>
          c.group === group && handle(c.handle).toLowerCase() === h && c.source === entry.source,
      );
      if (credit) links.set(credit, links.has(credit) ? null : row);
      if (!byKind.has(kind)) byKind.set(kind, []);
      byKind.get(kind).push(row);
    }
    for (const [credit, row] of links) {
      // A later story uses public group and fact text as its join key. The
      // fact must also identify a unique milestone after private keys disappear.
      const repeats = credits.some(
        (other) =>
          other !== credit && other.group === credit.group && key(other.fact) === key(credit.fact),
      );
      if (row && !repeats) row.relatedFact = credit.fact.trim();
    }
    return [...byKind.values()].flatMap((rows) => {
      const ranked = comparable(rows);
      const direction = rows[0].kind === "song" ? 1 : -1;
      return rows.sort((a, b) => (ranked ? direction * (a.value - b.value) : 0) || b.year - a.year);
    });
  }

  const api = { review, comparable };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapCredits = api;
})();
