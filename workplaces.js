// Build the ranking locally before resolving any artwork. Never turn strings
// from a follower's bio into URLs, file paths, or downloadable image sources.
(function () {
  "use strict";
  const node = typeof module !== "undefined";
  const Employers = node ? require("./employers") : globalThis.WrapEmployers;
  const { bundledTeams } = node ? require("./model") : globalThis.WrapModel;
  const lower = (name) => name.normalize("NFKC").toLowerCase();

  // Public domains for common gaps in the icon package. Other employers
  // can supply a checked domain in highlights without a repository change.
  const domains = new Map(
    Object.entries({
      "Sarvam AI": "sarvam.ai",
      Microsoft: "microsoft.com",
      LinkedIn: "linkedin.com",
      Salesforce: "salesforce.com",
      Adobe: "adobe.com",
      Slack: "slack.com",
      Walmart: "walmart.com",
      Flipkart: "flipkart.com",
      PhonePe: "phonepe.com",
      Paytm: "paytm.com",
      Rippling: "rippling.com",
      "Goldman Sachs": "goldmansachs.com",
      McKinsey: "mckinsey.com",
      Deloitte: "deloitte.com",
    }).map(([label, domain]) => [lower(label), { label, domain }]),
  );

  function settings(highlights) {
    const mappings = new Map();
    function register({ label, aliases = [], domain, exclude = false }) {
      if (
        typeof label !== "string" ||
        !Array.isArray(aliases) ||
        aliases.some((a) => typeof a !== "string") ||
        typeof exclude !== "boolean" ||
        (domain !== undefined &&
          (typeof domain !== "string" ||
            domain.length > 253 ||
            !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)))
      )
        throw Error(
          "Use a public workplace name, exact aliases and a bare lowercase company domain.",
        );
      const k = lower(label);
      const prior = mappings.get(k);
      if (prior?.domain && domain && prior.domain !== domain)
        throw Error("Conflicting domains for a workplace.");
      mappings.set(k, {
        label,
        aliases: [...new Set([...(prior?.aliases || []), ...aliases])],
        domain: domain ?? prior?.domain,
        exclude: exclude || !!prior?.exclude,
      });
    }
    if (highlights.employer) register(highlights.employer);
    for (const team of highlights.teams || []) if (team.label) register(team);
    const entries = highlights.workplaces ?? [];
    if (!Array.isArray(entries)) throw Error("workplaces must be an array.");
    for (const row of entries) {
      if (
        !row ||
        Object.keys(row).some((k) => !["label", "aliases", "domain", "exclude"].includes(k))
      )
        throw Error(
          "Workplaces accept only label, aliases, domain and exclude. Counts come from the export.",
        );
      register(row);
    }
    return mappings;
  }

  function rank(profiles, highlights = {}, icons = [], reviewedOnly = false) {
    const mappings = settings(highlights);
    const selections = [...mappings.values()].map(({ label, aliases }) => ({ label, aliases }));
    const rows = Employers.ranked(profiles, selections, { indices: true });
    const byName = new Map(rows.map((row) => [lower(row.label), row]));
    const bundled = new Map(bundledTeams.map((t) => [lower(t.label), t]));
    const catalog = new Map(icons.map((i) => [lower(i.title), i]));
    // Source-checked affiliations can supplement bio evidence. Never add a
    // second vote for someone who also states the role in their bio.
    for (const team of highlights.teams || []) {
      const label = team.label || bundledTeams.find((t) => t.key === team.key)?.label;
      const i = profiles.findIndex(
        (p) => !p.protected && p.handle && lower(p.handle) === lower(team.handle.replace(/^@/, "")),
      );
      if (!label || i < 0) continue;
      const key = lower(label);
      const row = byName.get(key) || { label, indices: [] };
      if (!row.indices.includes(i)) row.indices.push(i);
      row.reviewed = true;
      byName.set(key, row);
    }
    const candidates = [];
    for (const [key, row] of byName) {
      if (reviewedOnly && !row.reviewed) continue;
      const config = mappings.get(key);
      if (config?.exclude) continue;
      const local = bundled.get(key);
      const fallback = domains.get(key);
      const icon = catalog.get(key);
      // A checked domain can disambiguate an unrelated brand with the same name.
      const slug = config?.domain ? undefined : icon?.slug;
      const domain = config?.domain ?? fallback?.domain;
      const label = local?.label ?? config?.label ?? icon?.title ?? fallback?.label ?? row.label;
      candidates.push({
        label,
        count: row.indices.length,
        indices: row.indices,
        reviewed: !!row.reviewed,
        local,
        slug,
        domain,
        unresolved: !local && !slug && !domain,
      });
    }
    return candidates.sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, "en", { sensitivity: "base" }),
    );
  }

  // Keep the cutoff independent of network availability. Missing artwork
  // leaves a gap rather than elevating an unrelated lower-ranked employer.
  async function apply(model, profiles, highlights, provider, mode = "auto") {
    delete model.logoBasis;
    delete model.hasReviewedRoles;
    if (mode === "off") {
      model.logos = [];
      model.reviewed = false;
      return [];
    }
    const ranked = rank(profiles, highlights, provider.icons, mode === "reviewed");
    const top = ranked.slice(0, 10);
    const results = await Promise.all(
      top.map(async (item, i) => {
        const { label, count, local, slug, domain } = item;
        if (item.unresolved) return null;
        if (local) return { ...local, count };
        let png;
        try {
          png = await provider.image({ slug, domain });
        } catch {
          return null;
        }
        if (!png) return null;
        return { key: "company-" + (i + 1), label, count, size: 66, png };
      }),
    );
    model.logos = results.filter(Boolean);
    const displayed = top.filter((t, i) => results[i]);
    model.reviewed = displayed.length > 0 && displayed.every((r) => r.reviewed);
    if (model.reviewed) model.logoBasis = "reviewed";
    if (model.logos.length && !model.reviewed) {
      model.logoBasis = "bios";
      if (displayed.some((r) => r.reviewed)) model.hasReviewedRoles = true;
    }
    return top.filter((t, i) => !results[i]);
  }
  const api = { rank, apply };
  if (node) module.exports = api;
  else globalThis.WrapWorkplaces = api;
})();
