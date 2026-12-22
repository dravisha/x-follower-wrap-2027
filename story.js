// Plan one public story from reviewed records. Drawing and text review share
// this ordering. Keep role prevalence separate from the choice of a headline.
(function () {
  "use strict";
  const credits = typeof module !== "undefined" ? require("./credits") : globalThis.WrapCredits;
  const count = (n) => n.toLocaleString("en-US");
  const Editorial =
    typeof module !== "undefined" ? require("./editorial") : globalThis.WrapEditorial;
  const clean = (text) =>
    text
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const labels = { film: "Screen credits", song: "Chart performance", paper: "Research papers" };
  const asOf = (w) =>
    new Date(w.asOf).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  function source(w) {
    return [w.context, w.year, w.index, w.metric && asOf(w)].filter(Boolean).join(" · ");
  }
  function mentionsMetric(w) {
    if (!w?.relatedFact || !w.metric) return false;
    const phrase = w.relatedFact.toLowerCase().replaceAll(",", "");
    const val = w.metric.toLowerCase().replaceAll(",", "");
    const i = phrase.indexOf(val);
    return i >= 0 && !/\d/.test(phrase[i - 1] || "") && !/\d/.test(phrase[i + val.length] || "");
  }
  function measurement(w) {
    if (!w.metric) return "";
    return w.kind === "film"
      ? w.metric + " worldwide"
      : w.kind === "song"
        ? "Peak " + w.metric
        : w.metric;
  }
  // Prefer outcomes over self-descriptions. No comparison between the
  // magnitude of a film gross, the number of citations and a chart rank.
  function strength({ fact, work, group, standalone }) {
    if (!standalone && Editorial.weakness?.(fact, group || "")) return -10;
    let score = work ? 3 : 0;
    if (/\d/.test(fact)) score += 2;
    if (
      /\b(won|awarded|record|champion|prize|olympic|translated|sold|grossed|charted|premiered|patented|discovered|detected|debut)\b/i.test(
        fact,
      )
    )
      score += 2;
    if (
      /\b(reached|raised|published|built|designed|invented|cited|citations|shipped|caught)\b/i.test(
        fact,
      )
    )
      score++;
    if (/\b(mentions?|other bios|matched|followers? describe|interested in)\b/i.test(fact))
      score -= 6;
    return score;
  }

  function stories(m) {
    const seen = new Set(),
      works = m.works || [];
    // Reuse the exact reviewed wording. A shared profession alone is never
    // enough to put a project title next to somebody's achievement.
    const items = [];
    if (m.employer) {
      const { fact } = m.employer;
      seen.add(clean(fact));
      items.push({ field: "Workplaces", fact, employer: true });
    }
    for (const row of m.milestones) {
      const id = clean(row.fact);
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        ...row,
        work: works.find((w) => w.relatedFact === row.fact && w.group === row.group),
      });
    }
    for (const work of works) {
      if (items.some((r) => r.work === work)) continue;
      items.push({
        group: work.group,
        field: labels[work.kind],
        fact: work.title,
        work,
        standalone: true,
      });
    }
    return items;
  }

  function industry(m) {
    const types = new Set((m.works || []).map((w) => w.kind));
    const roles = m.themes.map((t) => t.label).join(" ");
    if (m.raised || m.aum) return "capital";
    if (types.has("film") || types.has("song"))
      return types.size === 1 && types.has("song") ? "music" : "screen";
    if (types.has("paper") || /research|scientist|academic/i.test(roles)) return "science";
    if (/actor|musician|singer|artist|cinema|filmmaker/i.test(roles)) return "screen";
    if (/design|game dev|illustrator|architect/i.test(roles)) return "studio";
    return "feature";
  }
  function financeLine(m) {
    const n = m.companyCount;
    if (n)
      return (
        (n === 1
          ? "A company founded by a follower raised "
          : count(n) + " companies founded by my followers raised ") + m.raisedAll
      );
    if (m.aum)
      return (
        (m.firms === 1
          ? "An investor from a firm managing "
          : "Investors from " + count(m.firms) + " firms managing ") +
        m.aum +
        (m.firms === 1 ? " follows me" : " follow me")
      );
    return "";
  }
  function plan(m) {
    const layout = industry(m),
      works = m.works || [];
    const items = stories(m);
    const choice = (r) => (m.lead ? r?.group === m.lead : r?.employer);
    const ordered = items
      .slice()
      .sort((a, b) => Number(!!choice(b)) - Number(!!choice(a)) || strength(b) - strength(a));
    // For a filmography, a chart or a bibliography the list is already ordered
    // by the credit validator. Don't give a newer work a higher implied rank.
    const collection =
      works.length > 1 &&
      works.every((w) => w.kind === works[0].kind) &&
      items.every((r) => r.work) &&
      !m.lead &&
      !m.raised &&
      !m.aum;
    if (collection) {
      const ranked = credits.comparable(works) && works[0].value !== works[1].value;
      const subject = labels[works[0].kind];
      const headline = ranked
        ? {
            film: "The highest worldwide gross among " + works.length + " films I checked",
            song: "The highest chart position among " + works.length + " songs I checked",
            paper: "The most cited paper among " + works.length + " studies I checked",
          }[works[0].kind]
        : subject + " from my followers";
      const list = works.map((w) => items.find((r) => r.work === w));
      return {
        layout,
        headline,
        collection: true,
        ranked,
        lead: list[0],
        rest: list.slice(1),
        ordered: list,
      };
    }
    const capital = financeLine(m);
    const affiliations = m.reviewed
      ? "People from " +
        count(m.logos.length) +
        (m.logoBasis === "reviewed"
          ? m.logos.length === 1
            ? " team"
            : " teams"
          : m.logos.length === 1
            ? " tech team"
            : " tech teams") +
        " follow me"
      : "";
    // Funding and team panels leave the headline as the only place for
    // a group that has no representation in either panel.
    const uncovered =
      (m.reviewed || m.logoBasis === "bios") && (!m.bottom || m.bottom === "teams")
        ? ordered.find(
            (r) => r.group && !m.organizationGroups?.includes(r.group) && strength(r) >= 0,
          )
        : null;
    const lead = capital && !choice(ordered[0]) ? uncovered : ordered[0];
    const headline = lead ? lead.fact : capital || affiliations;
    const rest = ordered.filter((r) => r !== lead);
    // Preserve one contribution per represented role before adding secondary works.
    const groups = new Set(lead?.group ? [lead.group] : []);
    const first = [],
      extra = [];
    for (const item of rest) {
      if (item.group && groups.has(item.group)) extra.push(item);
      else first.push(item);
      if (item.group) groups.add(item.group);
    }
    return { layout, lead, headline, rest: first.concat(extra), ordered };
  }
  const api = { financeLine, plan, stories, measurement, source, asOf, mentionsMetric };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapStory = api;
})();
