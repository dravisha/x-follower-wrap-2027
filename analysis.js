// Local Apify / CSV analysis. No storage, DOM access or network requests.
(function () {
  "use strict";

  // Suppress this job title only for founder classification. Preserve the rest
  // of the bio so a separate founder role still counts and keywords stay literal.
  function withoutFounderOffice(bio) {
    return bio.replace(
      /(?<![\p{L}\p{N}_])(?:co[ -]?)?founders?(?: ?['’‘ʼ\u0301]s?)?[ -]+offices?(?![\p{L}\p{N}_])/giu,
      " ",
    );
  }

  // Reuse the same literal role spellings for discovery, group counts,
  // broader themes and shortlist eligibility. Broader topics add terms below.
  const roleTerms = {
    founders: [
      "founder",
      "founders",
      "cofounder",
      "cofounders",
      "co-founder",
      "co-founders",
      "fundador",
      "fundadora",
      "fundadores",
      "fundadoras",
      "cofundador",
      "cofundadora",
      "fondateur",
      "fondatrice",
      "cofondateur",
      "cofondatrice",
      "gründer",
      "gründerin",
      "mitgründer",
      "mitgründerin",
      "fondatore",
      "oprichter",
      "pendiri",
      "संस्थापक",
      "सहसंस्थापक",
      "创始人",
      "联合创始人",
    ],
    investors: [
      "investor",
      "investors",
      "venture capitalist",
      "VC",
      "VCs",
      "angel investor",
      "general partner",
      "venture partner",
      "fund manager",
      "inversor",
      "inversora",
      "inversionista",
      "investidor",
      "investidora",
      "investisseur",
      "investisseuse",
      "investorin",
      "निवेशक",
      "投资人",
    ],
    engineers: [
      "engineer",
      "engineers",
      "engineering",
      "swe",
      "sde",
      "sre",
      "swe1",
      "swe2",
      "swe3",
      "sde1",
      "sde2",
      "sde3",
      "ingeniero",
      "ingeniera",
      "engenheiro",
      "engenheira",
      "ingénieur",
      "ingénieure",
      "ingenieur",
      "ingenieurin",
      "इंजीनियर",
      "工程师",
    ],
    developers: [
      "developer",
      "developers",
      "programmer",
      "programmers",
      "coder",
      "coders",
      "dev",
      "devs",
      "desarrollador",
      "desarrolladora",
      "programador",
      "programadora",
      "desenvolvedor",
      "desenvolvedora",
      "développeur",
      "développeuse",
      "entwickler",
      "entwicklerin",
      "डेवलपर",
      "开发者",
    ],
    marketers: [
      "marketer",
      "marketers",
      "marketing",
      "CMO",
      "PMM",
      "GTM",
      "go-to-market",
      "go to market",
      "chief marketing officer",
      "head of marketing",
      "marketing lead",
      "marketing manager",
      "marketing director",
      "marketing specialist",
      "growth lead",
      "head of growth",
      "growth manager",
      "growth hacker",
      "growth strategist",
      "demand generation",
      "demand gen",
      "brand manager",
      "brand strategist",
      "social media manager",
      "media buyer",
      "SEO specialist",
      "SEO manager",
      "mercadólogo",
      "mercadóloga",
      "mercadotecnia",
      "मार्केटिंग",
    ],
  };
  // These terms are fixed strings, never data from a profile or a user.
  function roleMatch(...keys) {
    const terms = keys.flatMap((k) => roleTerms[k]).join("|");
    const pattern = new RegExp(
      "(?<![\\p{L}\\p{M}\\p{N}_])(?:" + terms + ")(?![\\p{L}\\p{M}\\p{N}_])",
      "iu",
    );
    return (bio) => pattern.test(bio);
  }
  const founders = roleMatch("founders");
  function founderMatch(bio) {
    return founders(withoutFounderOffice(bio));
  }

  function hasFounderTerm(text) {
    return founderMatch(normalizeBio(text));
  }

  const topics = [
    [
      "Startups & founders",
      "Startups",
      /\b(?:entrepreneurs?|entrepreneurship|startups?)\b/i,
      founderMatch,
    ],
    [
      "Software & engineering",
      "Engineering",
      /\b(?:software|cto)\b/i,
      roleMatch("engineers", "developers"),
    ],
    [
      "AI & machine learning",
      "AI",
      /\b(?:ai|artificial intelligence|ml|machine learning|deep learning|gen[ -]?ai|generative ai|agentic|llms?|nlp|computer vision|mlops)\b/i,
    ],
    ["Design", "Design", /\b(?:design|designers?|ux|ui|uxd)\b/i],
    ["Product", "Product", /\b(?:product|pms?|productdesign|productmanager)\b/i],
    [
      "Marketing & growth",
      "Marketing",
      /\b(?:growth|sales|distribution)\b/i,
      roleMatch("marketers"),
    ],
    [
      "Finance & investing",
      "Investing",
      /\b(?:venture capital|investing|investments?)\b/i,
      roleMatch("investors"),
    ],
    [
      "Creative work",
      "Creative",
      /\b(?:creator|creative|writer|artist|author|filmmaker|content|podcast|youtuber|photographer|writing)\b/i,
    ],
  ];
  const stop = new Set(
    (
      "and the to in of for at my ex on with about is are prev co " +
      "as by from or be am it we me our us an this that all you your he she they them his her him hers theirs ours yours " +
      "full stack front end " +
      "can have has was but not just here now formerly previously views own com https http www dm"
    ).split(" "),
  );
  const acronyms = new Set("ai ml nlp ux ui vc ceo cto coo cfo pm swe sde llm".split(" "));

  // Parse quoted fields including embedded newlines and doubled quotes. Preserve ID text.
  function csv(text) {
    const rows = [];
    let row = [],
      field = "",
      quoted = false,
      closed = false;
    const separator = text.split(/[\r\n]/, 1)[0].match(/[,;\t]/)?.[0] || ",";
    const invalid = () => {
      throw new Error("Invalid CSV quoting. Try a fresh JSON export.");
    };
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === undefined) invalid();
        else if (c !== '"') field += c;
        else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === separator || c === "\r" || c === "\n" || c === undefined) {
        row.push(field);
        field = "";
        closed = false;
        if (c !== separator) {
          if (row.some((cell) => cell.trim())) rows.push(row);
          row = [];
          if (c === "\r" && text[i + 1] === "\n") i++;
        }
      } else if (c === '"' && !field && !closed) {
        quoted = true;
      } else if (c === '"' || closed) {
        invalid();
      } else {
        field += c;
      }
    }
    const headers = rows.shift() || [];
    if (!headers.length || new Set(headers.map(key)).size !== headers.length) {
      throw new Error("CSV needs a single header row with distinct column names.");
    }
    return rows.map((cells) => {
      if (cells.length !== headers.length)
        throw new Error("CSV row length differs from the header.");
      return Object.fromEntries(headers.map((header, i) => [header, cells[i]]));
    });
  }

  function parse(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("Choose a nonempty export.");
    text = text.trimStart();
    if (!/^[\[{]/.test(text)) return csv(text);

    // Some exporters write 64-bit X IDs as integers. Quote long integer tokens
    // before JSON.parse rounds them, leaving existing strings (including bios) alone.
    if (/\d{16}/.test(text)) {
      // Match a complete JSON number so fractional or exponent digits can
      // never be mistaken for a standalone integer.
      text = text.replace(
        /"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
        (token) => (/^\d{16,}$/.test(token) ? '"' + token + '"' : token),
      );
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      try {
        return text
          .split(/\r?\n/)
          .filter((line) => line.trim())
          .map((line) => JSON.parse(line));
      } catch {
        throw new Error("Invalid JSON or JSONL. Export the dataset items again.");
      }
    }
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.data?.items)) return data.data.items;
    return [data];
  }

  const key = (k) => k.toLowerCase().replace(/[\s_-]/g, "");
  function string(value) {
    if (value == null) return "";
    if (typeof value !== "string") throw new Error("Expected plain text profile fields.");
    return value.replace(/\0/g, "").trim();
  }
  function handle(value) {
    const h = string(value).replace(/^@/, "");
    if (h && !/^[a-z0-9_]{1,15}$/i.test(h))
      throw new Error("Invalid X handle. Export the original fields.");
    return h;
  }
  function id(value) {
    if (value == null || value === "") return "";
    const digits =
      typeof value === "number" && Number.isSafeInteger(value) ? String(value) : string(value);
    if (!/^\d{1,22}$/.test(digits))
      throw new Error("Invalid account ID. Try the original JSON export.");
    return digits;
  }

  function read(files) {
    const profiles = [];
    let source = "",
      sourceID = "",
      skipped = 0;
    for (const file of files) {
      const rows = parse(file);
      let valid = 0,
        hasBioField = false;
      for (const row of rows) {
        if (!row || typeof row !== "object" || Array.isArray(row)) {
          throw new Error("Each export row must describe one follower.");
        }
        const r = Object.create(null);
        for (const k of Object.keys(row)) r[key(k)] = row[k];
        const status = string(r.status).toLowerCase();
        if (status && status !== "success" && status !== "ok") {
          skipped++;
          continue;
        }
        const type = string(r.relationshiptype || r.listtype || r.relationship);
        if (type && !/^followers?$/i.test(type))
          throw new Error("Export followers only, not following.");
        const target = handle(r.sourcescreenname || r.sourceusername || r.sourcehandle);
        const targetID = id(r.sourceuserid);
        if (
          (source && target && source.toLowerCase() !== target.toLowerCase()) ||
          (sourceID && targetID && sourceID !== targetID)
        ) {
          throw new Error("Use exports from just one X account at a time.");
        }
        source ||= target;
        sourceID ||= targetID;
        hasBioField ||= "description" in r || "bio" in r || "biography" in r;
        const profile = {
          id: id(r.userid || r.idstr || r.accountid || r.id),
          handle: handle(r.screenname || r.username || r.handle),
          name: string(r.name || r.displayname),
          bio: string(r.description || r.bio || r.biography),
          protected: /^(true|yes|1)$/i.test(
            String(r.protected ?? r.isprotected ?? r.private ?? r.isprivate ?? "").trim(),
          ),
        };
        if (!profile.id && !profile.handle && !profile.name) {
          throw new Error("Each follower needs a name, handle or account ID.");
        }
        profiles.push(profile);
        valid++;
      }
      if (valid && !hasBioField)
        throw new Error("Include the description or bio column in your export.");
    }
    if (!profiles.length) throw new Error("No successful follower rows found in the export.");
    return { source, skipped, profiles };
  }

  function deduplicate(rows) {
    // Match ID-less rows to a unique ID regardless of file order. Two distinct IDs
    // can have used the same handle. Never merge people merely by display name.
    const ids = new Map();
    for (const row of rows) {
      if (!row.id || !row.handle) continue;
      const h = row.handle.toLowerCase();
      ids.set(h, ids.has(h) && ids.get(h) !== row.id ? null : row.id);
    }
    const unique = new Map();
    for (const row of rows) {
      const h = row.handle.toLowerCase();
      if (!row.id && ids.get(h) === null) {
        throw new Error("A handle matches multiple accounts. Use exports with account IDs.");
      }
      const account = row.id || ids.get(h);
      const identity = account ? "id:" + account : h ? "handle:" + h : row;
      const first = unique.get(identity);
      if (!first) unique.set(identity, row);
      else {
        first.id ||= row.id;
        first.handle ||= row.handle;
        first.name ||= row.name;
        first.bio ||= row.bio;
        first.protected ||= row.protected;
      }
    }
    return [...unique.values()];
  }

  // Different account IDs can share one handle across snapshots. A role
  // citation keyed only by handle cannot safely identify either account.
  function researchHandles(profiles) {
    const seen = new Set(),
      eligible = new Set();
    for (const p of profiles) {
      if (!p.handle) continue;
      const key = p.handle.toLowerCase();
      if (seen.has(key) || p.protected) eligible.delete(key);
      else eligible.add(key);
      seen.add(key);
    }
    return eligible;
  }

  // Company names and genuine @handles can both be useful in a bio.
  // An email domain or a link containing the same text is neither.
  function bioSignals(text) {
    const companyText = string(text)
      .normalize("NFKC")
      .replace(/(?:https?:\/\/|www\.)\S+/giu, " ")
      .replace(/[^\s,;|]+/g, (token) =>
        /(?:\b[\w-]+\.[a-z]{2,}\b|[\p{L}\p{N}_+%-]@)/iu.test(token) ? " " : token,
      )
      .replace(/\s+/g, " ")
      .trim();
    const pattern = /(?<![\p{L}\p{N}_@])@([a-z0-9_]{1,15})(?![\p{L}\p{N}_@])/giu;
    const mentions = Array.from(companyText.matchAll(pattern), (match) => match[1]);
    return { mentions, companyText };
  }

  function normalizeBio(text) {
    return string(text)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[‐‑‒–—−]/g, "-")
      .replace(/\S+/g, (token) =>
        /@|https?:\/\/|www\.|\b[\w-]+\.[a-z]{2,}\b/.test(token) ? " " : token,
      )
      .replace(/\s+/g, " ")
      .trim();
  }

  const byCount = ([a, x], [b, y]) => y - x || a.localeCompare(b, "en");

  function keywordTotals(normalizedBios) {
    const counts = new Map();
    for (const bio of normalizedBios) {
      for (const word of new Set(bio.match(/[\p{L}\p{M}\p{N}_]+/gu))) {
        if (/^[a-z]{2,20}$/.test(word) && !stop.has(word))
          counts.set(word, (counts.get(word) || 0) + 1);
      }
    }
    return counts;
  }

  function rankKeywords(normalizedBios) {
    return [...keywordTotals(normalizedBios)]
      .filter(([, count]) => count >= 2)
      .sort(byCount)
      .slice(0, 12)
      .map(([word, count]) => ({
        label: acronyms.has(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1),
        count,
      }));
  }

  function keywordCounts(bios) {
    return rankKeywords(bios.map(normalizeBio));
  }

  function analyze(files) {
    if (!Array.isArray(files) || !files.length) throw new Error("Choose one or more exports.");
    const { source, skipped, profiles: rows } = read(files);
    const profiles = deduplicate(rows);
    const bios = [],
      pairs = new Map();
    const themes = topics.map(([label]) => ({ label, count: 0 }));
    let protectedCount = 0;
    for (const profile of profiles) {
      if (profile.protected) protectedCount++;
      if (!profile.bio) continue;
      const bio = normalizeBio(profile.bio);
      bios.push(bio);
      const matched = [];
      topics.forEach(([, short, pattern, alternative], i) => {
        if (!pattern.test(bio) && !alternative?.(bio)) return;
        themes[i].count++;
        for (const previous of matched) {
          const pair = previous + " + " + short;
          pairs.set(pair, (pairs.get(pair) || 0) + 1);
        }
        matched.push(short);
      });
    }
    const overlaps = [...pairs].sort(byCount).map(([label, count]) => ({ label, count }));
    const words = rankKeywords(bios);
    return {
      source,
      total: profiles.length,
      withBio: bios.length,
      skipped,
      duplicates: rows.length - profiles.length,
      protectedCount,
      themes: themes.filter((t) => t.count).sort((a, b) => b.count - a.count),
      overlaps,
      words,
      profiles,
    };
  }

  const api = Object.freeze({
    analyze,
    researchHandles,
    normalizeBio,
    keywordCounts,
    keywordTotals,
    bioSignals,
    withoutFounderOffice,
    hasFounderTerm,
    roleTerms,
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.WrapData = api;
})();
