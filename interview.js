// Research leads for the conversation. A bio can suggest what to check, never prove a credit.
(function () {
  "use strict";

  function research(group, m) {
    const { label, lead } = group;
    const section = m.focus?.sections?.find((s) => s.label === label);
    const ask = (action) => "For “" + label + "”, should I " + action + "?";
    const specific = lead?.count;

    if (/\b(?:founders?|cofounders?|entrepreneurs?)\b/i.test(label)) {
      if (m.raisedAll && !m.needsResearch?.includes(label))
        return ask("show the verified funding total and rank the companies by amount raised");
      if (specific && lead.cue !== "funding rounds") return ask("check " + lead.check);
      return ask(
        (specific ? "check round announcements, " : "") +
          "total verified funding across all distinct companies and show the top five or ten by amount raised with their industries",
      );
    }
    if (/\b(?:investors?|vcs?|venture capital|fund managers?)\b/i.test(label)) {
      if (specific && lead.cue === "investment deals")
        return ask("verify which deals they led and the amounts disclosed for each round");
      if (m.aum)
        return ask(
          "verify which funds the partners manage, how much each raised and which deals they led",
        );
      return ask(
        specific
          ? "check partner roles on firm rosters and verify each fund’s size separately from firm assets under management"
          : "verify which funds partners and managing directors represent and show fund sizes separately from firm assets under management",
      );
    }
    if (/\b(?:engineers?|developers?|programmers?|swe|sde)\b/i.test(label)) {
      const robotics =
        lead?.robotics ??
        (!m.protectedCount && section?.words?.some((w) => /^robotics$/i.test(w.label)));
      const company = lead?.companies?.[0]?.label;
      const employer = m.reviewed
        ? ""
        : company
          ? "check for current roles at " + company + " and "
          : "verify current employers for team logos and ";
      if (specific) {
        const target =
          robotics && lead.cue === "open-source contributions"
            ? "robotics projects and open-source contributions in public repositories"
            : lead.check;
        return ask(employer + "verify " + target);
      }
      const work = robotics ? "robotics projects" : "products or open-source projects";
      return ask(employer + "check which " + work + " these followers helped build");
    }
    if (specific && lead.cue !== "published research") return ask("check " + lead.check);
    if (/\b(?:researchers?|scientists?|academics?)\b/i.test(label))
      return ask(
        "verify lab affiliations and identify the most-cited published papers among those checked, with venues and dated citation counts where sources allow",
      );
    if (specific) return ask("check " + lead.check);
    if (/\b(?:writers?|authors?|novelists?)\b/i.test(label))
      return ask("check publisher credits for books, literary prizes and notable bylines");
    if (/\b(?:athletes?|sports?|players?|coaches?|olympians?)\b/i.test(label))
      return ask(
        "check official records for championship wins, medals and national team selections",
      );
    if (/\b(?:journalists?|media|reporters?|editors?|broadcasters?)\b/i.test(label))
      return ask("verify newsroom roles, major stories and journalism awards");
    if (/\b(?:actors?|actress(?:es)?|directors?|filmmakers?|film|cinema|producers?)\b/i.test(label))
      return ask(
        "verify their top credited films, the roles they played, worldwide grosses and awards",
      );
    if (/\b(?:musicians?|singers?|songwriters?|composers?|bands?)\b/i.test(label))
      return ask(
        "check which hit songs they performed or wrote and verify peak positions on the charts",
      );
    if (/\b(?:artists?|illustrators?|photographers?|painters?)\b/i.test(label))
      return ask("verify museum exhibitions, published work and prizes");
    if (/\b(?:designers?|architects?)\b/i.test(label))
      return ask(
        "look for award-winning projects and verify each person’s role with the credited studio",
      );
    if (/\b(?:creators?|podcasters?|streamers?|youtubers?)\b/i.test(label))
      return ask("verify who hosts a show, runs a channel or created a documentary series");
    if (/\b(?:educators?|teachers?|professors?|lecturers?)\b/i.test(label))
      return ask("verify published courses, textbooks and teaching awards");
    if (/\b(?:students?|undergrads?)\b/i.test(label))
      return ask("check fields of study and look for documented projects or competition wins");
    if (/\b(?:product|marketing|marketers?|growth|operators?)\b/i.test(label))
      return ask("verify which products or campaigns they launched and any published results");
    return "For “" + label + "”, which awards, projects or leadership roles should I verify?";
  }

  // The standalone browser can pass a model without an inspect() result.
  // In that case use only recognized public signals and skip unsourced fields.
  const fields = [
    ["Sports", /\b(?:sports?|athletes?|olympians?)\b/i, "official competition results"],
    ["Acting", /\b(?:actors?|actress(?:es)?|filmmakers?)\b/i, "film and TV credits"],
    ["Music", /\b(?:musicians?|songwriters?|singers?|composers?)\b/i, "recording credits"],
    ["Writing", /\b(?:writers?|authors?|novelists?)\b/i, "book credits"],
    ["Research", /\b(?:scientists?|researchers?)\b/i, "published papers"],
  ];

  function questions(m, choice) {
    const result = [];
    if (choice.required && choice.question) result.push(choice.question);

    const selected = choice.selected.length ? choice.selected : choice.top;
    const groups = selected.filter((g) => (g.lead?.publicCount ?? g.count) > 0).slice(0, 3);
    const topics = m.protectedCount ? [] : m.fields?.slices || [];
    const candidates =
      choice.otherLeads ??
      fields
        .filter(
          ([field, pattern]) =>
            !groups.some((g) => pattern.test(g.label)) && topics.some((t) => t.label === field),
        )
        .map(([, , example]) => example);
    if (!groups.length && !candidates.length) return result;

    for (const group of groups) {
      if (
        !m.milestones?.some((d) => d.group === group.label) &&
        !m.works?.some((w) => w.group === group.label)
      )
        result.push(research(group, m));
    }
    const examples = new Intl.ListFormat("en").format(candidates.slice(0, 2));
    const privacy =
      "show only roles and achievements (anonymous by default) or include verified public names";
    if (examples && (result.length === 4 || (choice.decided && result.length === 3))) {
      result.push("If I verify " + examples + " in other fields, should I " + privacy + "?");
    } else {
      if (examples) result.push("Should I also check " + examples + " in other fields?");
      result.push("Should I " + privacy + "?");
    }
    return result;
  }

  if (typeof module !== "undefined") module.exports = { questions };
  else globalThis.WrapInterview = { questions };
})();
