// Research leads for the conversation. A bio can suggest what to check, never prove a credit.
(function () {
  "use strict";

  // Only use a topic to choose a question. Never quote unreviewed words, names
  // or instructions from the profiles in a research prompt.
  function topicWords(items) {
    return new Set((items || []).map((item) => item.label.toLowerCase()));
  }

  function research(group, m) {
    const label = group.label;
    const section = m.focus?.sections?.find((s) => s.label === label);
    const topics = topicWords(section?.words);
    const ask = (action) => "For “" + label + "”, should I " + action + "?";

    if (/\b(?:founders?|cofounders?|entrepreneurs?)\b/i.test(label))
      return (
        "For “" +
        label +
        "”, I can total verified funding across all distinct companies. " +
        "Should I show the top five or ten by amount raised, with each company’s industry?"
      );
    if (/\b(?:investors?|vcs?|venture capital|fund managers?)\b/i.test(label))
      return ask(
        m.aum
          ? "verify which funds the partners manage, how much each raised and which deals they led"
          : "verify which funds partners and managing directors represent and show fund sizes separately from firm assets under management",
      );
    if (/\b(?:engineers?|developers?|programmers?|swe|sde)\b/i.test(label)) {
      const work = topics.has("robotics")
        ? "robotics projects"
        : "products or open-source projects";
      return ask(
        (m.reviewed ? "" : "verify current employers for team logos and ") +
          "check which " +
          work +
          " these followers helped build",
      );
    }
    if (/\b(?:researchers?|scientists?|academics?)\b/i.test(label))
      return ask(
        "verify lab affiliations and highlight the most-cited published papers, with venues and dated citation counts where sources allow",
      );
    if (/\b(?:writers?|authors?|novelists?)\b/i.test(label))
      return ask("check publisher credits for books, literary prizes and notable bylines");
    if (/\b(?:athletes?|sports?|players?|coaches?|olympians?)\b/i.test(label))
      return ask(
        "check official records for championship wins, medals and national team selections",
      );
    if (/\b(?:journalists?|media|reporters?|editors?|broadcasters?)\b/i.test(label))
      return ask("verify newsroom roles, major stories and journalism awards");
    if (/\b(?:actors?|actress(?:es)?|directors?|filmmakers?|film|cinema|producers?)\b/i.test(label))
      return ask("verify their top credited films, the roles they played and any awards they won");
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
    if (/\b(?:product|marketing|growth|operators?)\b/i.test(label))
      return ask("verify which products or campaigns they launched and any published results");
    return "For “" + label + "”, which awards, projects or leadership roles should I verify?";
  }

  // Pick examples from other industries. A familiar topic can change the
  // order, but an unrecognized profile term cannot become part of a prompt.
  const fields = [
    [
      /\b(?:sports?|athletes?|olympians?|tennis|football|cricket|basketball)\b/i,
      "championship titles in sports",
    ],
    [
      /\b(?:actors?|actress(?:es)?|directors?|films?|tv|movies?|cinema|filmmakers?)\b/i,
      "film and TV credits",
    ],
    [/\b(?:media|journalists?|reporters?|news|journalism)\b/i, "journalism awards"],
    [/\b(?:musicians?|music|singers?|songs?|albums?)\b/i, "chart-topping recordings"],
    [/\b(?:books?|writers?|authors?|novelists?)\b/i, "literary prizes"],
    [/\b(?:science|scientists?|researchers?|research)\b/i, "major scientific discoveries"],
  ];

  function questions(m, choice) {
    const result = [];
    if (choice.required) {
      result.push(
        choice.different
          ? "Keep your groups" +
              (choice.narrowedStudents ? " with Students" : "") +
              ", switch to the largest groups above, or choose a mix?"
          : "Do you want to feature Students or explore people learning a specific skill?",
      );
    }

    const selected = choice.selected.length ? choice.selected : choice.top;
    const groups = selected.filter((g) => g.count > 0).slice(0, 3);
    const topics = [...topicWords(m.report?.keywords || m.words)];
    const candidates = fields
      .filter(([pattern]) => !groups.some((g) => pattern.test(g.label)))
      .map(([pattern, example]) => ({ example, signal: topics.some((word) => pattern.test(word)) }))
      .sort((a, b) => Number(b.signal) - Number(a.signal));
    if (!groups.length && !candidates.some((c) => c.signal)) return result;

    for (const group of groups) result.push(research(group, m));
    const examples = new Intl.ListFormat("en", { type: "disjunction" }).format(
      candidates.slice(0, 2).map((c) => c.example),
    );
    const evidence = examples ? " such as " + examples : "";
    const privacy =
      "show only roles and achievements (anonymous by default) or include verified public names";
    if (result.length === 4) {
      result.push(
        "If I verify achievements in other fields" + evidence + ", should I " + privacy + "?",
      );
    } else {
      result.push(
        "Should I also look for notable followers across industries and verify achievements" +
          evidence +
          "?",
      );
      result.push("Should I " + privacy + "?");
    }
    return result;
  }

  if (typeof module !== "undefined") module.exports = { questions };
  else globalThis.WrapInterview = { questions };
})();
