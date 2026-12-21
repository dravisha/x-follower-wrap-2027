// One 4:5 artboard shared by the offline preview and the command line.
globalThis.paintWrap = async function (canvas, m) {
  const { num, percent } = WrapModel;
  await document.fonts.load("500 40px Inter");
  await document.fonts.ready;
  canvas.width = 2048;
  canvas.height = 2560;
  const c = canvas.getContext("2d");
  c.scale(1.6, 1.6);
  const muted = "#505050",
    hair = "#ccc",
    white = "#fff",
    black = "#000";
  function rect(x, y, w, h, fill = black) {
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
    c.font = weight + " " + size + "px Inter, Arial, sans-serif";
    c.fillStyle = color;
    c.textAlign = align;
    c.letterSpacing = size * space + "px";
    c.fillText(s, x, y, width);
    return Math.min(c.measureText(s).width, width);
  }
  function ring(x, y) {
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
  function donut(x, y, p) {
    for (const [fraction, col] of [
      [1, "#e1e1e1"],
      [p, black],
    ]) {
      c.beginPath();
      c.strokeStyle = col;
      c.lineWidth = 11;
      c.arc(x, y, 35, -Math.PI / 2, Math.PI * (fraction * 2 - 0.5));
      c.stroke();
    }
  }
  function mark(key, x, y, size) {
    const {
      bounds: [a, b, d, e],
      commands,
      fillMode,
    } = WrapMarks[key];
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
  rect(0, 0, 1280, 1600, white);
  const label = m.handle ? "@" + m.handle : "On X";
  const width = text(61, 69, label, 28, 600);
  text(61 + width + 45, 69, m.date, 26, 450, "left", 520, muted);
  text(56, 166, "Who follows me on X?", 85, 560, "left", 913, black, -0.061);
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
  const terms = m.themes.length > 0;
  const themes = terms
    ? m.themes
    : [
        m.groups[0],
        m.groups[1],
        { label: "11+ words", count: m.groups.slice(2).reduce((a, b) => a + b.count, 0) },
      ];
  title(
    60,
    328,
    m.focus
      ? "Groups in my audience"
      : terms
        ? themes.length === 3
          ? "Top three themes in follower bios"
          : "Themes in follower bios"
        : "How long are the bios?",
    670,
  );
  const overlap = m.focus
    ? m.focus.overlap > 0
      ? " · Groups overlap"
      : ""
    : themes.length > 1 && m.overlaps.length
      ? " · Topics overlap"
      : "";
  note(1220, 326, "Share of " + num(m.withBio) + " bios" + overlap, 464, "right");
  themes.forEach(({ label, count }, i) => {
    const x = 60 + (i * 1195) / themes.length;
    donut(x + 43, 408, count / m.withBio);
    text(x + 102, 431, percent(count, m.withBio), 69, 500, "left", 279, black, -0.052);
    text(x, 489, label, 28, 500, "left", 370);
  });
  rect(60, 531, 1160, 1.8);
  title(60, 595, "Most common keywords", 532);
  note(60, 637, "Number of bios containing each word", 528);
  rect(638, 577, 1.3, 336, hair);
  const n = m.founders.length,
    counts = ["", "One", "Two", "Three", "Four", "Five"];
  const details = m.focus?.details;
  const focused = details?.length > 0;
  const right = n
    ? m.founders
    : focused
      ? details.map((d) => ({ label: d.group + " · " + d.label, count: d.count }))
      : m.focus
        ? m.groups
        : m.overlaps.length
          ? m.overlaps
          : m.groups;
  title(
    683,
    595,
    n
      ? n === 5
        ? "Top five founders who follow me"
        : n === 1
          ? "A founder who follows me"
          : counts[n] + " founders who follow me"
      : focused
        ? "Inside these groups"
        : !m.focus && m.overlaps.length
          ? "Themes that overlap"
          : "Bio length",
    536,
  );
  note(
    683,
    637,
    n
      ? "Space"
      : focused
        ? "Group · Detail"
        : !m.focus && m.overlaps.length
          ? "Pair of themes"
          : "Word count",
    338,
  );
  note(1219, 637, n ? "Funding" : focused ? "Matches" : "Bios", 175, "right");
  if (!m.words.length) {
    note(60, 709, "No repeated keywords found.", 530);
    note(60, 748, "Try a larger sample.", 530);
  }
  const bar = m.words.some((w) => w.label.length > 10) ? 293 : 205;
  m.words.forEach(({ label, count }, i) => {
    const y = 700 + 52 * i;
    text(60, y, label, 28, 500, "left", bar - 76);
    rect(bar, y - 17, 479 - bar, 13, "#eee");
    rect(bar, y - 17, ((479 - bar) * count) / m.words[0].count, 13);
    text(590, y, num(count), 27, 500, "right", 103);
  });
  right.forEach(({ label, value, count }, i) => {
    const y = 700 + 52 * i;
    text(683, y, label, 27, 450, "left", n ? 375 : 422);
    text(1219, y, value || num(count), 28, 560, "right", 151);
    if (i < right.length - 1) rect(683, y + 16, 537, 1.15, hair);
  });
  rect(0, 956, 1280, 182);
  rect(638, 985, 1, 123, "#707070");
  function stat(align, val, first, second) {
    const x = align === "left" ? 60 : 1219;
    text(x, 1033, val, 72, 500, align, 537, white, -0.053);
    text(x, 1077, first, 25.5, 450, align, 537, white, -0.019);
    text(x, 1109, second, 25.5, 450, align, 537, white, -0.019);
  }
  const role =
    m.md && m.partner ? "partners or managing directors" : m.md ? "managing directors" : "partners";
  if (m.firms === 1)
    stat(
      "left",
      m.aum,
      "managed by a VC firm whose",
      m.md ? "managing director follows me" : "partner follows me",
    );
  else if (m.aum) stat("left", m.aum, "managed by " + m.firms + " VC firms whose", role + " follow me");
  else if (m.focus)
    stat(
      "left",
      num(m.focus.total),
      m.themes.length === 1 ? "bios match the group" : "bios match at least one group",
      "among the profiles I analyzed",
    );
  else stat("left", percent(m.withBio, m.total), "of the followers I analyzed", "wrote a bio");
  if (n)
    stat(
      "right",
      m.raised,
      n === 1
        ? "raised by the company"
        : "raised in total by the " + counts[n].toLowerCase() + " companies",
      "in the table above",
    );
  else if (focused && details.some((d) => d.count)) {
    const detail = m.focus.featured;
    stat(
      "right",
      percent(detail.count, detail.base),
      detail.group + " · " + detail.label,
      num(detail.count) +
        " of " +
        num(detail.base) +
        (detail.checked ? " profiles confirmed" : " bios match"),
    );
  } else if (m.focus && m.themes.length > 1)
    stat("right", num(m.focus.overlap), "bios match two or more", "of the groups above");
  else
    stat(
      "right",
      num(m.median) + (m.median === 1 ? " word" : " words"),
      "median length of a bio",
      "among followers with one",
    );
  if (m.logos.length) {
    title(
      60,
      1206,
      m.reviewed
        ? m.logos.length === 10
          ? "Ten tech teams in my audience"
          : "Teams in my audience"
        : "Tech names in follower bios",
    );
    note(
      60,
      1252,
      m.reviewed
        ? "People who work on these teams follow me."
        : "Mentions in bios across a list of ten companies. A mention alone doesn’t establish employment.",
      1160,
    );
    const cols = Math.ceil(m.logos.length / (m.logos.length > 5 ? 2 : 1));
    m.logos.forEach(({ key, label, size, count }, i) => {
      const ncol = Math.min(cols, m.logos.length - Math.floor(i / cols) * cols);
      const x = 640 + ((i % cols) - (ncol - 1) / 2) * 239.5;
      const y = m.logos.length <= 5 ? 1382 : 1323 + Math.floor(i / cols) * 123;
      mark(key, x, y, size);
      text(x, y + 63, label + (m.reviewed ? "" : " · " + num(count)), 22.6, 540, "center", 228);
    });
  } else if (m.focus && m.focus.sections.some((s) => s.words.length)) {
    title(60, 1206, "Top keywords by group");
    note(
      60,
      1252,
      "Number of matching bios that contain each word. A word needs at least two mentions.",
      1160,
    );
    for (const [i, group] of m.focus.sections.entries()) {
      const span = 1195 / m.themes.length;
      const x = 60 + i * span;
      title(x, 1326, group.label, span - 53);
      rect(x, 1351, span - 45, 1.3, hair);
      if (!group.words.length) note(x, 1402, "No repeated words", span - 53);
      group.words.forEach((w, j) => {
        text(x, 1400 + 49 * j, w.label, 28, 450, "left", span - 153);
        text(x + span - 45, 1400 + 49 * j, num(w.count), 28, 560, "right", 100);
      });
    }
  } else {
    title(60, 1206, "How people write their bios");
    note(60, 1252, "Each bio can include more than one of these.", 1160);
    m.writing.forEach(({ label, count }, i) => {
      const x = 60 + 297 * i;
      text(x, 1370, percent(count, m.withBio), 57, 530, "left", 263, black, -0.044);
      rect(x, 1404, 254, 10, "#eee");
      rect(x, 1404, (254 * count) / m.withBio, 10);
      text(x, 1475, label, 30, 500, "left", 260);
    });
  }
  rect(60, 1539, 1160, 1.2, hair);
  const footer = m.demo
    ? "Fictional data for illustration. No real follower relationships or financial claims."
    : m.focus?.details.some((d) => d.checked)
      ? "Based on X bios and reviewed sources. Confirmed profile counts are minimums. Financial figures are rounded."
      : n || m.aum
        ? "X bios and user-supplied public sources. Figures are rounded and may reflect different reporting dates."
        : "Based on the imported X profiles. Themes and keywords use English text. Counts reflect the sample analyzed.";
  text(60, 1575, footer, 20, 410, "left", 1160, muted, -0.01);
};
