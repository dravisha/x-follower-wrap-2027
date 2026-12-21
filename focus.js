// Literal word and phrase matching for a user's chosen profile groups.
// The report contains counts only. No profile names, handles or citations.
(function () {
  "use strict";
  const api = typeof module !== "undefined" ? require("./analysis") : globalThis.WrapData;
  const common = {
    founders: ["founder", "founders", "cofounder", "cofounders", "co-founder", "co-founders"],
    investors: [
      "investor",
      "investors",
      "venture capitalist",
      "angel investor",
      "VC",
      "general partner",
    ],
    engineers: ["engineer", "engineers", "engineering", "swe", "sde"],
    designers: ["designer", "designers", "ux", "ui", "product design"],
    writers: ["writer", "writers", "novelist", "author", "authors", "copywriter"],
    researchers: ["researcher", "researchers", "research scientist", "research fellow"],
    educators: ["educator", "educators", "teacher", "teachers", "professor", "lecturer"],
    creators: ["creator", "creators", "youtuber", "streamer", "podcaster"],
    musicians: ["musician", "musicians", "songwriter", "singer", "composer", "guitarist"],
    students: ["student", "students", "undergrad", "phd candidate"],
  };
  function simple(s) {
    return s
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => {
        const key = label.toLowerCase();
        return { label, terms: Object.hasOwn(common, key) ? common[key] : [label] };
      });
  }
  function label(s, max) {
    if (typeof s !== "string" || !s.trim() || s.length > max || /[@\n\r]/.test(s))
      throw Error("Use a short label without handles, up to " + max + " characters.");
    return s.trim();
  }
  function matcher(terms) {
    if (!Array.isArray(terms) || !terms.length || terms.length > 60)
      throw Error("List 1–60 phrases per group or detail.");
    const words = terms.map((t) => {
      const clean = api.normalizeBio(label(t, 64));
      if (!clean.trim()) throw Error("Use words or phrases without links or handles.");
      return clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });
    const pattern = new RegExp(
      "(?:^|[^\\p{L}\\p{N}_])(?:" + words.join("|") + ")(?![\\p{L}\\p{N}_])",
      "u",
    );
    // Apply the role exclusion regardless of the display label or whether this
    // matcher is used for a group or a detail. Explicit office searches still work.
    const searchForFounder = terms.some(api.hasFounderTerm);
    return (bio) => pattern.test(searchForFounder ? api.withoutFounderOffice(bio) : bio);
  }
  function members(profiles, focus) {
    if (!Array.isArray(focus) || focus.length < 1 || focus.length > 3)
      throw Error("Choose one to three groups per graphic. Make another wrap for more.");
    const bios = profiles.filter((p) => p.bio).map((p) => ({ p, clean: api.normalizeBio(p.bio) }));
    const seen = new Set();
    return focus.map((group) => {
      const name = label(group.label, 24);
      if (seen.has(name.toLowerCase())) throw Error("Use distinct profile labels.");
      seen.add(name.toLowerCase());
      const match = matcher(group.terms);
      return {
        label: name,
        rows: bios.filter(({ clean }) => match(clean)),
        details: group.details ?? [],
      };
    });
  }
  function countVerified(evidence, rows) {
    if (!Array.isArray(evidence) || !evidence.length)
      throw Error("List the public evidence for each reviewed match.");
    const handles = new Set(
      rows.filter(({ p }) => p.handle && !p.protected).map(({ p }) => p.handle.toLowerCase()),
    );
    const counted = new Set();
    for (const item of evidence) {
      const h = String(item.handle).replace(/^@/, "").toLowerCase();
      if (!handles.has(h) || counted.has(h))
        throw Error("Each reviewed detail must match a distinct public follower in that group.");
      let url;
      try {
        url = new URL(item.source);
      } catch {
        throw Error("Provide an HTTPS source per reviewed profile.");
      }
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /(^|\.)example\.(com|org|net)$/.test(url.hostname)
      )
        throw Error("Use genuine public HTTPS sources for profile evidence.");
      counted.add(h);
    }
    return counted.size;
  }
  function summarize(profiles, focus) {
    const groups = members(profiles, focus);
    const allBios = profiles.filter((p) => p.bio).map((p) => api.normalizeBio(p.bio));
    const seen = new Map();
    const details = [];
    const sections = groups.map(({ label: group, rows, details: items }) => {
      for (const { p } of rows) seen.set(p, 1 + (seen.get(p) || 0));
      if (!Array.isArray(items)) throw Error("Each group’s details must be a list.");
      for (const item of items) {
        const name = label(item.label, 26);
        const checked = item.evidence !== undefined;
        if (checked && item.terms) throw Error("Choose evidence or terms for each detail.");
        const match = checked ? null : matcher(item.terms);
        const count = checked
          ? countVerified(item.evidence, rows)
          : rows.filter((r) => match(r.clean)).length;
        const outside = checked ? null : allBios.filter(match).length - count;
        details.push({ group, label: name, count, base: rows.length, checked, outside });
      }
      return {
        label: group,
        count: rows.length,
        words: api.keywordCounts(rows.map(({ p }) => p.bio)).slice(0, 3),
      };
    });
    if (details.length > 5) throw Error("Choose up to five details across the three groups.");
    // With no detail definitions, compare common words in each group to the other bios.
    // Require reasonable sample sizes and avoid choosing the group's own search words.
    if (!details.length) {
      for (const [i, group] of groups.entries()) {
        const base = group.rows.length,
          rest = allBios.length - base;
        if (base < 30 || rest < 30) continue;
        const defining = new Set(
          focus[i].terms
            .join(" ")
            .toLowerCase()
            .match(/[a-z]+/g) || [],
        );
        const candidates = api
          .keywordCounts(group.rows.map((r) => r.p.bio))
          .filter((w) => w.count >= 5 && !defining.has(w.label.toLowerCase()))
          .map((w) => {
            const test = matcher([w.label]);
            const count = group.rows.filter((r) => test(r.clean)).length;
            const outside = allBios.filter(test).length - count;
            return { label: w.label, count, outside, gap: count / base - outside / rest };
          })
          .filter((x) => x.count >= 5 && x.gap >= 0.05)
          .sort((a, b) => b.gap - a.gap);
        if (candidates.length) {
          const { label, count, outside } = candidates[0];
          details.push({
            group: group.label,
            label,
            count,
            base,
            checked: false,
            outside,
            automatic: true,
          });
        }
      }
    }
    const featured =
      [...details]
        .filter((d) => d.count)
        .sort((a, b) => Number(b.checked) - Number(a.checked) || b.count - a.count)[0] || null;
    return {
      sections,
      details,
      featured,
      total: seen.size,
      overlap: [...seen.values()].filter((n) => n > 1).length,
    };
  }
  const exposed = { simple, members, summarize };
  if (typeof module !== "undefined") module.exports = exposed;
  else globalThis.WrapFocus = exposed;
})();
