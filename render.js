// Both the image and the report consume only bundled vectors or the local
// loader's rasterized PNGs. Never give an image decoder a URL or a file path.
function logoArtwork(item) {
  if (item.png != null) {
    if (
      typeof item.png !== "string" ||
      !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(item.png)
    )
      throw Error("Expected an embedded PNG for a workplace logo.");
    return { png: item.png };
  }
  const mark = globalThis.WrapMarks?.[item.key];
  if (!mark?.commands) throw Error("Missing artwork for a workplace logo.");
  return { mark };
}

function bioLogoCaption(m) {
  if (m.logoBasis !== "bios" || !m.logos.length) return "";
  return m.hasReviewedRoles ? "Public bios and reviewed roles" : "Self-reported in public bios";
}

async function decodeLogo(item) {
  const { png } = logoArtwork(item);
  if (typeof module !== "undefined") {
    const bytes = Buffer.from(png.split(",")[1], "base64");
    return require("@napi-rs/canvas").loadImage(bytes);
  }
  const image = new Image();
  image.src = png;
  await image.decode();
  return image;
}

// One 4:5 artboard shared by the offline preview and the command line.
async function paintWrap(canvas, m) {
  if (typeof document !== "undefined") {
    await document.fonts.load("500 40px Inter");
    await document.fonts.ready;
  }
  canvas.width = 2048;
  canvas.height = 2560;
  const c = canvas.getContext("2d");
  c.scale(1.6, 1.6);
  // Keep decoded images private to this render, even when concurrent wraps
  // contain the same brand key with different artwork.
  const images = new Map();
  await Promise.all(
    m.logos
      .filter((item) => item.png != null)
      .map(async (item) => {
        images.set(item, await decodeLogo(item));
      }),
  );
  compose(m, c, images);
}

// Visit exactly the same sections and labels as the final image. The transcript
// needs neither a canvas nor a browser. Section names describe the layout only.
function infographicDraft(m) {
  return compose(m, null);
}

function compose(m, c, images) {
  const bioCaption = bioLogoCaption(m);
  const { num, percent } =
    typeof module !== "undefined" ? require("./model.js") : globalThis.WrapModel;
  const sections = [];
  let cells;
  function section(label) {
    if (c) return;
    sections.push({ label, rows: [] });
    row();
  }
  function row() {
    if (c) return;
    cells = [];
    sections.at(-1).rows.push(cells);
  }
  const muted = "#505050",
    hair = "#ccc",
    white = "#fff",
    black = "#000";
  function rect(x, y, w, h, fill = black) {
    if (!c) return;
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function text(
    x,
    y,
    s,
    size = 28,
    weight = 450,
    align = "left",
    width = 1160,
    color = black,
    space = -0.025,
  ) {
    if (!c) {
      cells.push(String(s));
      return 0;
    }
    c.font = weight + " " + size + "px Inter, Arial, sans-serif";
    c.fillStyle = color;
    c.textAlign = align;
    c.letterSpacing = size * space + "px";
    c.fillText(s, x, y, width);
    return Math.min(c.measureText(s).width, width);
  }
  function ring(x, y) {
    if (!c) return;
    c.save();
    c.translate(x, y);
    c.rotate((-28 * Math.PI) / 180);
    c.strokeStyle = black;
    c.lineWidth = 1.18;
    for (let i = 0; i < 56; i++) {
      const a = (2 * Math.PI * i) / 56;
      c.beginPath();
      c.ellipse(
        71 * Math.cos(a),
        58 * Math.sin(a),
        41 + 6.9 * Math.cos(3 * a),
        21 + 4.6 * Math.cos(2 * a),
        a + 0.45 * Math.sin(2 * a) + 0.14,
        0,
        Math.PI * 2,
      );
      c.stroke();
    }
    c.restore();
  }
  function donut(x, y, p, radius = 35) {
    if (!c) return;
    for (const [fraction, col] of [
      [1, "#e1e1e1"],
      [p, black],
    ]) {
      c.beginPath();
      c.strokeStyle = col;
      c.lineWidth = Math.min(31, radius * 0.31);
      c.arc(x, y, radius, -Math.PI / 2, Math.PI * (fraction * 2 - 0.5));
      c.stroke();
    }
  }
  function mark(item, x, y, size) {
    if (!c) return;
    const image = images.get(item);
    if (image) {
      const scale = size / Math.max(image.width, image.height);
      const w = image.width * scale,
        h = image.height * scale;
      c.drawImage(image, x - w / 2, y - h / 2, w, h);
      return;
    }
    const {
      bounds: [a, b, d, e],
      commands,
      fillMode,
    } = logoArtwork(item).mark;
    const scale = size / Math.max(d - a, e - b);
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.translate(-(d + a) / 2, -(e + b) / 2);
    c.beginPath();
    for (const [op, ...v] of commands) {
      if (op === "moveTo") c.moveTo(...v);
      else if (op === "lineTo") c.lineTo(...v);
      else if (op === "curveTo") c.bezierCurveTo(...v);
      else if (op === "close") c.closePath();
    }
    c.fillStyle = black;
    c.fill(fillMode === 0 ? "evenodd" : "nonzero");
    c.restore();
  }
  const title = (x, y, s, w = 1160) => text(x, y, s, 35, 560, "left", w, black, -0.038);
  const note = (x, y, s, w, align = "left") => text(x, y, s, 24, 440, align, w, muted);
  const capture = () =>
    sections.map(({ label, rows }) => ({
      label,
      rows: rows.filter((r) => r.length).map((r) => r.join(" · ")),
    }));
  rect(0, 0, 1280, 1600, white);
  const Story = typeof module !== "undefined" ? require("./story") : globalThis.WrapStory;
  const Poster = typeof module !== "undefined" ? require("./poster") : globalThis.WrapPoster;
  const plan = Story.plan(m);
  // Keep the workplace grid on small accounts without padding an empty
  // keyword chart. Use a neutral header unless a story was reviewed.
  if (
    bioCaption &&
    !plan.headline &&
    (!m.bottom || m.bottom === "teams") &&
    (m.withBio < 20 || !m.words.length)
  )
    plan.headline = "Who follows me on X?";
  if (plan.headline && m.bottom !== "comparisons" && !m.chosenFinding) {
    Poster.paint(m, plan, { c, section, row, text, rect, mark, num, percent, bioCaption });
    return c ? undefined : capture();
  }
  section("Header");
  const label = m.handle ? "@" + m.handle : "On X";
  const width = text(61, 69, label, 28, 600);
  text(61 + width + 45, 69, m.date, 26, 450, "left", 520, muted);
  row();
  text(56, 166, "Who follows me on X?", 85, 560, "left", 913, black, -0.061);
  row();
  text(
    62,
    224,
    num(m.total) +
      (m.total === 1 ? " follower" : " followers") +
      " analyzed. " +
      num(m.withBio) +
      " had a bio.",
    32,
    400,
    "left",
    890,
    muted,
  );
  ring(1094, 142);
  rect(60, 269, 1160, 2);
  const n = m.founders.length;
  const matched = m.themes.filter((g) => g.count > 0);
  const writing = m.writing.filter((g) => g.count > 0).sort((a, b) => b.count - a.count);
  const lengths = m.groups.filter((g) => g.count > 0);
  const groups = m.focus?.sections.filter((g) => g.count > 0) || [];
  const share = "Share of " + num(m.withBio) + (m.withBio === 1 ? " bio" : " bios");
  const terms = matched.length > 0;
  const themes = terms
    ? matched
    : [
        m.groups[0],
        m.groups[1],
        { label: "11+ words", count: m.groups.slice(2).reduce((a, b) => a + b.count, 0) },
      ].filter((g) => g.count > 0);
  const heading = !terms
    ? "Bio length"
    : m.focus
      ? "Groups in my audience"
      : themes.length === 3
        ? "Top three themes in follower bios"
        : "Themes in follower bios";
  const overlap = m.focus
    ? m.focus.overlap > 0
      ? " · Groups overlap"
      : ""
    : terms && themes.length > 1 && m.overlaps.length
      ? " · Topics overlap"
      : "";
  const sparse =
    !plan.headline &&
    !m.bottom &&
    !m.chart &&
    !m.insights.length &&
    !m.fields.diverse &&
    !m.logos.length &&
    !(m.topics?.length >= 2) &&
    (m.withBio < 20 ||
      !m.words.length ||
      (!writing.length && !groups.some((g) => g.words.length) && !m.overlaps.length));
  if (sparse) {
    // One or two charts, sized to the actual evidence. Skip empty groups,
    // keyword panels and writing-style placeholders on small exports.
    const charts = [];
    if (terms) charts.push([heading, matched, share + overlap]);
    if (m.words.length)
      charts.push([
        "Most common keywords",
        m.words,
        m.wordShare ? "Share of bios containing each word" : "Number of bios containing each word",
      ]);
    if (writing.length && charts.length < 2)
      charts.push(["How people write their bios", writing, share]);
    if (!charts.length) charts.push(["Bio length", lengths, share]);
    const rows = charts.reduce((n, [, items]) => n + items.length, 0);
    const span = (1250 - charts.length * 124) / rows;
    let top = 290;
    for (const [name, items, sub] of charts) {
      section(name === heading ? "Audience percentages" : name);
      title(60, top + 60, name, 665);
      note(1220, top + 59, sub, 460, "right");
      top += 124;
      const size = Math.min(88, span * 0.35);
      for (const { label, count } of items) {
        row();
        const y = top + span * 0.46;
        const words = items === m.words;
        const measure =
          words && !m.wordShare
            ? num(count) + (count === 1 ? " bio" : " bios")
            : percent(count, m.withBio);
        if (span >= 450) {
          const cy = top + span * 0.43;
          const radius = Math.min(200, span * 0.24);
          donut(70 + radius, cy, count / m.withBio, radius);
          const x = 155 + 2 * radius;
          text(x, cy - 23, label, 50, 530, "left", 1220 - x);
          text(x, cy + 93, measure, 112, 540, "left", 1220 - x, black, -0.06);
          top += span;
          continue;
        }
        text(60, y, label, size, 540, "left", 770, black, -0.04);
        text(1220, y, measure, size, 530, "right", 360, black, -0.05);
        rect(60, y + span * 0.15, 1160, 14, "#eee");
        rect(60, y + span * 0.15, (1160 * count) / m.withBio, 14);
        top += span;
      }
    }
    return finish();
  }
  section("Audience percentages");
  title(60, 328, heading, 670);
  note(1220, 326, share + overlap, 464, "right");
  themes.forEach(({ label, count }, i) => {
    row();
    const x = 60 + (i * 1195) / themes.length;
    donut(x + 43, 408, count / m.withBio);
    text(x, groups.length ? 473 : 489, label, 29, 540, "left", 370);
    text(x + 102, 431, percent(count, m.withBio), 69, 500, "left", 279, black, -0.052);
    if (groups.length) note(x, 506, groups[i].definition, 365);
  });
  rect(60, 531, 1160, 1.8);
  const feature = m.insights[0];
  const bottom =
    m.bottom ||
    (m.reviewed || bioCaption
      ? "teams"
      : m.fields.diverse
        ? "fields"
        : m.topics?.length >= 2
          ? "topics"
          : null);
  {
    section("Left column · keyword chart");
    title(60, 595, "Most common keywords", 532);
    note(
      60,
      637,
      m.wordShare ? "Share of bios containing each word" : "Number of bios containing each word",
      528,
    );
    rect(638, 577, 1.3, 336, hair);
    const counts = ["", "One", "Two", "Three", "Four", "Five"];
    const pairs = m.overlaps.filter((p) => p.count >= 2);
    const broader =
      m.focus &&
      m.report.themes.length &&
      (m.chart === "themes" || !pairs.length || (!m.chart && pairs.length < 3));
    const right = n ? m.founders : broader ? m.report.themes.slice(0, 5) : pairs;
    if (!m.words.length) {
      note(60, 709, "No repeated keywords found.", 530);
    }
    const bar = m.words.some((w) => w.label.length > 10) ? 293 : 205;
    m.words.forEach(({ label, count }, i) => {
      row();
      const y = 700 + 52 * i;
      text(60, y, label, 28, 500, "left", bar - 76);
      rect(bar, y - 17, 479 - bar, 13, "#eee");
      rect(bar, y - 17, ((479 - bar) * count) / m.words[0].count, 13);
      text(590, y, m.wordShare ? percent(count, m.withBio) : num(count), 27, 500, "right", 103);
    });
    section("Right column");
    if (right.length) {
      title(
        683,
        595,
        n
          ? n === 5
            ? "Top five founders among those checked"
            : n === 1
              ? "A founder who follows me"
              : counts[n] + " founders who follow me"
          : broader
            ? "Topics across all bios"
            : "Topics that appear together",
        536,
      );
      note(683, 637, n ? "Space" : broader ? "Theme" : "Both themes in one bio", 355);
      note(1219, 637, n ? "Funding" : "Share of bios", 172, "right");
    } else {
      title(683, 595, "About these profiles", 535);
      note(
        683,
        650,
        num(m.withBio) +
          (m.withBio === 1 ? " profile includes a bio." : " profiles include a bio."),
        530,
      );
      note(683, 695, "There isn’t a repeated topic pair yet.", 530);
      note(683, 740, "Shares exclude blank bios.", 530);
    }
    right.forEach(({ label, value, count }, i) => {
      row();
      const y = 700 + 52 * i;
      text(683, y, label, 27, 450, "left", n ? 375 : 422);
      text(1219, y, value || percent(count, m.withBio), 28, 560, "right", 151);
      if (i < right.length - 1) rect(683, y + 16, 537, 1.15, hair);
    });
    section("Headline figures");
    rect(0, 956, 1280, 182);
    rect(638, 985, 1, 123, "#707070");
    function stat(align, val, first, second) {
      row();
      const x = align === "left" ? 60 : 1219;
      text(x, 1033, val, 72, 500, align, 537, white, -0.053);
      text(x, 1077, first, 25.5, 450, align, 537, white, -0.019);
      text(x, 1109, second, 25.5, 450, align, 537, white, -0.019);
    }
    const mainComparison = feature && !feature.checked && !n && !m.aum && !m.capital;
    if (mainComparison) {
      const rest = m.withBio - feature.base;
      stat(
        "left",
        percent(feature.count, feature.base),
        feature.group + " · " + feature.label,
        num(feature.count) + " of " + num(feature.base) + " matching bios",
      );
      stat(
        "right",
        percent(feature.outside, rest),
        "Other bios · " + feature.label,
        num(feature.outside) + " of " + num(rest) + " remaining bios",
      );
    } else {
      const { partners, directors } = m.investmentRoles;
      const roles = [
        partners && partners + (partners === 1 ? " partner" : " partners"),
        directors && directors + (directors === 1 ? " managing director" : " managing directors"),
      ]
        .filter(Boolean)
        .join(" and ");
      if (m.aum || m.capital) {
        stat(
          "left",
          m.capital || m.aum,
          (m.capital ? "in reported capital across " : "in assets managed by ") +
            num(m.firms) +
            (m.firms === 1 ? " VC firm" : " VC firms"),
          roles + (m.firms === 1 ? " follows me" : " follow me"),
        );
      } else if (feature?.checked) {
        stat(
          "left",
          num(feature.count) + "+",
          feature.group + " · " + feature.label,
          "confirmed from public sources",
        );
      } else if (feature) {
        stat(
          "left",
          percent(feature.count, feature.base),
          feature.group + " · " + feature.label,
          "compared with " +
            percent(feature.outside, m.withBio - feature.base) +
            " of all other bios",
        );
      } else if (m.focus && groups.length > 1 && m.focus.overlap) {
        stat(
          "left",
          percent(m.focus.overlap, m.focus.total),
          "of bios in the selected groups",
          "matched at least two of them",
        );
      } else
        stat("left", percent(m.withBio, m.total), "of the profiles I analyzed", "include a bio");
      if (m.companyCount > 5)
        stat(
          "right",
          m.raisedAll,
          "raised across all " + num(m.companyCount) + " verified companies",
          "including " + m.raised + " from the top five",
        );
      else if (n)
        stat(
          "right",
          m.raised,
          n === 1
            ? "raised by the company"
            : "raised in total by the " + counts[n].toLowerCase() + " companies",
          "in the table above",
        );
      else if ((m.aum || m.capital) && feature) {
        if (feature.checked)
          stat(
            "right",
            num(feature.count) + "+",
            feature.group + " · " + feature.label,
            "confirmed from public sources",
          );
        else
          stat(
            "right",
            percent(feature.count, feature.base),
            feature.group + " · " + feature.label,
            "compared with " +
              percent(feature.outside, m.withBio - feature.base) +
              " of all other bios",
          );
      } else if (m.focus && m.focus.total && groups.length > 1) {
        stat(
          "right",
          percent(m.focus.total, m.withBio),
          "of all nonempty bios match",
          "at least one selected group",
        );
      } else
        stat(
          "right",
          num(m.median) + (m.median === 1 ? " word" : " words"),
          "median length of a bio",
          "among followers with one",
        );
    }
  }
  const offset = m.raised && (m.aum || m.capital) ? 0 : 1;
  const more = m.insights.slice(offset, offset + 3);
  if (bottom === "fields") {
    section("Field breakdown · pie chart");
    const { slices, total } = m.fields;
    title(60, 1206, "Fields in my audience");
    note(
      60,
      1252,
      "Each of the " +
        num(total) +
        " bios with a recognized role counts once." +
        (m.fields.unknown
          ? " " +
            num(m.fields.unknown) +
            (m.fields.unknown === 1
              ? " unclassified bio excluded."
              : " unclassified bios excluded.")
          : ""),
      1160,
    );
    const shades = ["#080808", "#494949", "#727272", "#999", "#bbb", "#dedede"];
    let angle = -Math.PI / 2;
    const radius = 109;
    slices.forEach(({ label, count }, i) => {
      const end = angle + (Math.PI * 2 * count) / total;
      row();
      if (c) {
        c.beginPath();
        c.moveTo(190, 1394);
        c.arc(190, 1394, radius, angle, end);
        c.closePath();
        c.fillStyle = shades[i];
        c.fill();
        c.strokeStyle = white;
        c.lineWidth = 2.2;
        c.stroke();
      }
      angle = end;
      const x = 365 + 444 * Math.floor(i / 3),
        y = 1335 + 72 * (i % 3);
      rect(x, y - 23, 23, 23, shades[i]);
      text(x + 40, y, label, 28, 470, "left", 233);
      text(x + 378, y, percent(count, total), 29, 565, "right", 98);
    });
  } else if (bottom === "topics" && m.topics?.length) {
    section("Topics");
    title(60, 1206, "Other topics in their bios");
    note(60, 1251, "Share of nonempty bios mentioning each topic", 1160);
    const span = 1190 / m.topics.length;
    m.topics.forEach(({ label, count }, i) => {
      row();
      const x = 60 + i * span;
      text(x, 1356, percent(count, m.withBio), 52, 525, "left", span - 26, black, -0.045);
      rect(x, 1392, span - 40, 10, "#eee");
      rect(x, 1392, ((span - 40) * count) / m.topics[0].count, 10);
      text(x, 1473, label, 30, 490, "left", span - 30);
    });
  } else if (bottom === "milestones" && m.milestones.length) {
    section("Featured achievements");
    title(60, 1206, "People who follow me");
    note(60, 1252, "Selected roles and accomplishments checked against public sources.", 1160);
    m.milestones.forEach(({ field, fact }, i) => {
      row();
      const y = 1332 + 81 * i;
      rect(60, y - 47, 1160, 1.2, hair);
      text(60, y, field, 30, 580, "left", 280);
      text(369, y, fact, 29, 440, "left", 850);
    });
  } else if (m.logos.length && (!bottom || bottom === "teams")) {
    section("Team logos");
    title(
      60,
      1206,
      bioCaption
        ? "Where my followers work"
        : m.reviewed
          ? m.logos.length === 10
            ? "Ten tech teams in my audience"
            : "Teams in my audience"
          : "Tech names in follower bios",
    );
    note(
      60,
      1252,
      bioCaption ||
        (m.reviewed
          ? "People who work on these teams follow me."
          : "Mentions in bios across a list of ten companies. A mention alone doesn’t establish employment."),
      1160,
    );
    const cols = Math.ceil(m.logos.length / (m.logos.length > 5 ? 2 : 1));
    m.logos.forEach((item, i) => {
      const { label, size, count } = item;
      row();
      const ncol = Math.min(cols, m.logos.length - Math.floor(i / cols) * cols);
      const x = 640 + ((i % cols) - (ncol - 1) / 2) * 239.5;
      const y = m.logos.length <= 5 ? 1382 : 1323 + Math.floor(i / cols) * 123;
      mark(item, x, y, size);
      text(
        x,
        y + 63,
        label + (m.reviewed || bioCaption ? "" : " · " + num(count)),
        22.6,
        540,
        "center",
        228,
      );
    });
  } else if (more.length && m.bottom !== "words") {
    section("Other findings");
    title(60, 1206, "What else stands out?");
    note(60, 1251, "Each comparison uses the bios outside that group as its baseline.", 1160);
    note(60, 1310, "Group", 275);
    note(425, 1310, "Topic", 300);
    note(985, 1310, "In group", 185, "right");
    note(1220, 1310, "Other bios", 190, "right");
    more.forEach((d, i) => {
      row();
      const y = 1374 + i * 63;
      rect(60, y - 41, 1160, 1.25, hair);
      text(60, y, d.group, 29, 500, "left", 338);
      text(425, y, d.label, 29, 460, "left", 342);
      if (d.checked) text(1220, y, "At least " + num(d.count) + " verified", 28, 520, "right", 397);
      else {
        text(985, y, percent(d.count, d.base), 30, 580, "right", 172);
        text(1220, y, percent(d.outside, m.withBio - d.base), 30, 460, "right", 180);
      }
    });
  } else if (groups.some((s) => s.words.length)) {
    section("Group keywords");
    title(60, 1206, "Other words these groups use");
    note(
      60,
      1252,
      "Share of bios within each group. The terms used to find the group are excluded.",
      1160,
    );
    for (const [i, group] of groups.entries()) {
      const span = 1195 / groups.length;
      row();
      const x = 60 + i * span;
      title(x, 1326, group.label, span - 53);
      rect(x, 1351, span - 45, 1.3, hair);
      const words = group.words.filter(
        (w) => feature?.group !== group.label || feature.label !== w.label,
      );
      if (!words.length) note(x, 1402, "No other recurring terms", span - 53);
      words.forEach((w, j) => {
        text(x, 1400 + 49 * j, w.label, 28, 450, "left", span - 163);
        text(x + span - 45, 1400 + 49 * j, percent(w.count, group.count), 28, 560, "right", 110);
      });
    }
  } else {
    const content = writing.length ? writing : lengths;
    section(writing.length ? "Writing styles" : "Bio length");
    title(60, 1206, writing.length ? "How people write their bios" : "Bio length");
    note(60, 1252, writing.length ? "Each bio can include more than one of these." : share, 1160);
    const span = 1195 / content.length;
    content.forEach(({ label, count }, i) => {
      row();
      const x = 60 + span * i;
      text(x, 1370, percent(count, m.withBio), 57, 530, "left", span - 35, black, -0.044);
      rect(x, 1404, span - 35, 10, "#eee");
      rect(x, 1404, ((span - 35) * count) / m.withBio, 10);
      text(x, 1475, label, 30, 500, "left", span - 35);
    });
  }
  return finish();
  function finish() {
    rect(60, 1539, 1160, 1.2, hair);
    section("Footnote");
    const footer = m.demo
      ? "Fictional data for illustration. No real follower relationships or financial claims."
      : m.capitalNote ||
        (bioCaption && (!m.bottom || m.bottom === "teams")
          ? "Workplaces reflect public profiles. A follow implies no endorsement."
          : m.milestones.length || m.insights.some((d) => d.checked)
            ? "Based on follower bios and reviewed public sources. A follow does not imply endorsement."
            : n || m.aum
              ? "X bios and user-supplied public sources. Figures are rounded and may reflect different reporting dates."
              : "Based on nonempty bios. A match can describe a current role, a past role or an interest.");
    text(60, 1575, footer, 20, 410, "left", 1160, muted, -0.01);
    if (!c) return capture();
  }
}

if (typeof module !== "undefined")
  module.exports = { paintWrap, infographicDraft, logoArtwork, bioLogoCaption };
else Object.assign(globalThis, { paintWrap, infographicDraft, logoArtwork, bioLogoCaption });
