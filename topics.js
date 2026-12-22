// A fixed English vocabulary keeps free-form names and one-off phrases off
// the graphic. These are subjects mentioned in bios, never verified roles.
(function () {
  "use strict";
  const { normalizeBio } =
    typeof module !== "undefined" ? require("./analysis") : globalThis.WrapData;

  // Each label is also a search phrase. Match aliases literally and count a
  // profile just once even when it uses several names for the same subject.
  const subjects = [
    ["Open source", "opensource"],
    ["Robotics", "robot", "robots", "robotic"],
    ["Computer vision"],
    ["Language models", "language model", "llm", "llms"],
    ["Generative AI", "genai", "gen ai"],
    ["Deep learning"],
    ["Cybersecurity", "cyber security", "infosec"],
    ["Cloud computing"],
    ["Distributed systems"],
    ["Semiconductors", "semiconductor", "chip design", "microchips"],
    ["Quantum computing"],
    ["3D printing"],
    ["Indie games", "indie game", "indie gaming"],
    ["Hackathons", "hackathon"],
    ["Seed funding", "seed round", "seed rounds"],
    ["Private equity"],
    ["Fintech", "financial technology"],
    ["E-commerce", "ecommerce"],
    ["Real estate"],
    ["Retail"],
    ["Food security"],
    ["Supply chains", "supply chain", "logistics"],
    ["Automation", "automating"],
    ["Batteries", "battery"],
    ["Solar power", "solar energy", "solar panels", "solar microgrids"],
    ["Wind power", "wind energy", "wind farms", "wind farm"],
    ["Climate", "climatetech"],
    ["Conservation", "wildlife protection"],
    ["Marine life", "marine biology", "whale", "whales", "plankton"],
    ["Reefs", "reef", "corals"],
    [
      "Acoustics",
      "acoustic surveys",
      "hydrophones",
      "hydrophone",
      "underwater sound",
      "bioacoustics",
    ],
    ["Weather", "meteorology"],
    ["Astronomy", "astrophysics"],
    ["Spaceflight", "space flight", "space exploration"],
    ["Satellites", "satellite"],
    ["Microphones", "microphone"],
    ["Genomics", "genome", "genomes"],
    ["Biotech", "biotechnology"],
    ["Physics", "physicist", "physicists"],
    ["Chemistry", "chemist", "chemists"],
    ["Neuroscience"],
    ["Urban planning", "city planning"],
    ["Public transit", "public transport", "public transportation", "mass transit"],
    ["Architecture"],
    ["Housing"],
    ["Agriculture", "farming"],
    ["Cartography", "maps", "cartographer", "mapmaking"],
    ["Libraries", "library"],
    ["Science fiction", "sci fi", "scifi"],
    ["Short fiction", "short stories", "short story"],
    ["Poetry", "poems", "poem"],
    ["Newsletters", "newsletter"],
    ["Podcasts", "podcast", "podcasting", "podcaster", "podcasters"],
    ["Documentaries", "documentary"],
    ["Short films", "short film"],
    ["Animation", "animated", "animator", "animators", "stop motion"],
    ["Theatre", "theater", "broadway"],
    ["Comedy", "comedian"],
    ["Jazz"],
    ["Orchestras", "orchestra", "orchestral"],
    ["Live music", "concerts", "concert"],
    ["Sound design", "sound designer", "sound designers"],
    ["Field recording", "field recordings", "field sounds"],
    ["Photography", "photographer", "photographers"],
    ["Collage", "collages"],
    ["Ceramics", "pottery"],
    ["Typography", "type design", "lettering"],
    ["Exhibitions", "exhibition", "exhibits"],
    ["Workshops", "workshop"],
    ["Marathons", "marathon", "marathoner"],
    ["Trail running", "trail runs", "trail runner", "trail runners"],
    ["Basketball"],
    ["Baseball"],
    ["Football"],
    ["Soccer"],
    ["Swimming", "swimmer", "swimmers"],
    ["Cricket"],
    ["Tennis"],
    ["Cycling", "cyclist", "cyclists", "bicycling"],
    ["Mountain biking", "mountain bikes"],
    ["Chess"],
    ["Hiking", "hiker", "hikers"],
    ["Sailing", "sailor", "sailors"],
    ["Birdwatching", "birding", "birdwatcher"],
    ["Gardening", "gardener", "gardeners"],
    ["Baking", "sourdough"],
    ["Cooking", "recipes", "cookbooks", "cookbook"],
  ];

  // A discarded link or handle must break a phrase. For instance,
  // "open @somebody source" contains two words, not one open-source mention.
  const clean = (text) =>
    text
      .split(/\s+/u)
      .map((word) => normalizeBio(word) || "|")
      .join(" ")
      .replace(/-/g, " ");
  const labels = new Map();
  for (const phrases of subjects) {
    for (const phrase of phrases) labels.set(clean(phrase), phrases[0]);
  }
  // All alternatives come from the fixed vocabulary above, never from a bio.
  const alternatives = [...labels.keys()].sort((a, b) => b.length - a.length).join("|");
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{M}\\p{N}_])(?:" + alternatives + ")(?![\\p{L}\\p{M}\\p{N}_])",
    "gu",
  );
  function matches(text) {
    return new Set((clean(text).match(pattern) || []).map((phrase) => labels.get(phrase)));
  }

  // Input profiles have already been deduplicated by analysis.js. Protected
  // rows count only in aggregate and cannot introduce a new topic by themselves.
  function discover(profiles, focus, milestones = []) {
    const groups = Array.isArray(focus) ? focus : focus?.sections || [];
    const used = [
      ...groups.flatMap((group) => [group.label, group.definition, ...(group.terms || [])]),
      ...milestones.flatMap((item) => [item.field, item.fact, item.title]),
    ];
    const excluded = matches(used.filter(Boolean).join(" | "));
    const counts = new Map();
    let total = 0;
    for (const profile of profiles) {
      if (!profile.bio?.trim()) continue;
      total++;
      for (const label of matches(profile.bio)) {
        if (excluded.has(label)) continue;
        const entry = counts.get(label) || { label, count: 0, publicCount: 0 };
        entry.count++;
        if (!profile.protected) entry.publicCount++;
        counts.set(label, entry);
      }
    }
    return [...counts.values()]
      .filter(({ count, publicCount }) => publicCount >= 3 && count >= total * 0.005)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "en"))
      .slice(0, 5)
      .map(({ label, count }) => ({ label, count }));
  }

  // A large percentage alone cannot make an arbitrary token a headline.
  // Keep literal keyword charts independent from automatic story selection.
  const subjectsForComparisons = new Set([
    "art",
    "music",
    "books",
    "films",
    "movies",
    "games",
    "sports",
    "travel",
    "fashion",
    "history",
    "education",
    "healthcare",
    "payments",
    "energy",
    "transport",
    "mobility",
    "mathematics",
    "math",
    "sustainability",
    "nutrition",
    "food",
    "accessibility",
  ]);
  function isSubject(label) {
    const phrase = clean(label);
    return labels.has(phrase) || subjectsForComparisons.has(phrase);
  }
  const api = { discover, isSubject };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapTopics = api;
})();
