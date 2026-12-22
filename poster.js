// The same type, line art and chart geometry render in a browser and in Node.
// The motifs are illustrations, independent of the numbers in the charts.
(function () {
  "use strict";
  const Story = typeof module !== "undefined" ? require("./story") : globalThis.WrapStory;
  const ink = "#101010",
    paper = "#fff",
    grey = "#555",
    hair = "#ccc";
  const tau = Math.PI * 2;
  function motif(c, layout, x, y, r, color, background) {
    if (!c) return;
    c.save();
    c.translate(x, y);
    c.scale(r / 160, r / 160);
    c.strokeStyle = color;
    c.lineWidth = 1.9;
    function ellipse(x, y, w, h, angle = 0, fill = false) {
      c.beginPath();
      c.ellipse(x, y, w, h, angle, 0, tau);
      if (fill) {
        c.fillStyle = background;
        c.fill();
      }
      c.stroke();
    }
    if (layout === "capital") {
      // A twisting stack of ruled ellipses.
      c.rotate(0.35);
      for (let i = 0; i < 28; i++) {
        const t = i / 27;
        c.lineWidth = 2.3;
        ellipse(
          0,
          102 - 204 * t,
          125 - 35 * Math.sin(t * Math.PI),
          49,
          0.28 * Math.sin(tau * t),
          true,
        );
      }
      for (let i = 1; i < 8; i++) ellipse(0, -102, 125 - 14 * i, 49 - i * 5.45, 0);
    } else if (layout === "screen") {
      // Cut five apertures through the rings of a film reel.
      c.lineWidth = 2;
      for (let i = 0; i < 32; i++) ellipse(0, 0, 151 - i * 4.3, 151 - i * 4.3);
      for (let j = 0; j < 5; j++) {
        c.rotate(tau / 5);
        ellipse(0, -83, 41, 41, 0, true);
        ellipse(0, -83, 35, 35);
      }
      ellipse(0, 0, 8, 8);
    } else if (layout === "music") {
      c.rotate(-0.48);
      c.lineWidth = 1.8;
      for (let i = 0; i < 42; i++) {
        ellipse(0, 0, 151 - 2.9 * i, 151 - 2.9 * i, 0);
      }
      for (let k = 0; k < 2; k++) {
        c.rotate(Math.PI);
        for (let i = 0; i < 14; i++) {
          c.lineWidth = 1.7;
          const a = 0.04 * i - 0.32;
          c.beginPath();
          c.moveTo(33 * Math.cos(a), 33 * Math.sin(a));
          c.lineTo(150 * Math.cos(a), 150 * Math.sin(a));
          c.stroke();
        }
      }
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, 7, 0, tau);
      c.fill();
    } else if (layout === "science") {
      c.rotate(-0.24);
      for (let i = 0; i < 44; i++) {
        const t = i / 43;
        c.lineWidth = 1.9;
        c.beginPath();
        for (let j = 0; j <= 200; j++) {
          const a = j / 200;
          const s = Math.sin(a * Math.PI);
          const xx = (a - 0.5) * 311;
          const yy =
            (t - 0.5) * 185 +
            s * (71 * Math.sin((a * 1.48 + t * 0.71) * tau) + 18 * Math.sin((a * 3.5 - t) * tau));
          if (j === 0) c.moveTo(xx, yy);
          else c.lineTo(xx, yy);
        }
        c.stroke();
      }
    } else if (layout === "studio") {
      // Three faces of an impossible folded-paper cube.
      for (let side = 0; side < 3; side++) {
        c.rotate(tau / 3);
        for (let i = 0; i < 12; i++) {
          const a = i / 12,
            b = (i + 0.56) / 12;
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(a * 131, -a * 76);
          c.lineTo(b * 131, -b * 76);
          c.lineTo(b * 131, -b * 76 + 152);
          c.lineTo(a * 131, -a * 76 + 152);
          c.closePath();
          c.fill();
        }
      }
    } else {
      c.rotate(-0.42);
      for (let i = 0; i < 52; i++) {
        const t = (tau * i) / 52;
        ellipse(81 * Math.cos(t), 70 * Math.sin(t), 78, 33, t * 1.5);
      }
    }
    c.restore();
  }

  function paint(m, plan, api) {
    const { c, section, row, text, rect, mark, num, percent, bioCaption } = api;
    const { layout, headline, lead, rest, ranked, collection } = plan;
    const dark = layout === "screen" || layout === "music";
    const fg = dark ? paper : ink,
      bg = dark ? ink : paper;
    const finance = layout === "capital";
    const label = (x, y, s, w = 1160, col = grey, size = 24) =>
      text(x, y, s, size, 480, "left", w, col, -0.015);
    const right = (x, y, s, w = 535, col = ink, size = 26, weight = 480) =>
      text(x, y, s, size, weight, "right", w, col, -0.027);
    const rule = (y, col = hair) => rect(60, y, 1160, 1.7, col);
    const small = (x, y, s, w = 550, col = ink) => text(x, y, s, 22, 570, "left", w, col, 0.036);
    // Measure only in paint mode. The text-only draft always keeps each phrase
    // intact, even when the canvas needs two or three lines to fit it.
    function fit(x, cy, s, w, h, max, lines = 2, color = ink, weight = 560, space = -0.042) {
      if (!c) {
        text(x, cy, s);
        return;
      }
      const words = s.split(/\s+/);
      let size = Math.min(max, h),
        parts = [];
      for (; size >= 18; size--) {
        c.font = weight + " " + size + "px Inter, Arial, sans-serif";
        c.letterSpacing = size * space + "px";
        const width = (t) => c.measureText(t).width;
        parts = [];
        for (const word of words) {
          const before = parts.at(-1),
            next = before ? before + " " + word : word;
          if (before && width(next) <= w) parts[parts.length - 1] = next;
          else parts.push(word);
        }
        // The canvas can condense a single unbroken title at the minimum size.
        if (
          parts.length > lines ||
          parts.length * size * 1.06 > h ||
          (size > 18 && parts.some((p) => width(p) > w))
        )
          continue;
        // Balance the last two lines without ever changing the reading order.
        const k = parts.length - 1;
        if (k > 0) {
          let a = parts[k - 1].split(" ");
          while (a.length > 1) {
            const left = a.slice(0, -1).join(" "),
              right = a.at(-1) + " " + parts[k];
            if (
              width(right) > w ||
              Math.abs(width(left) - width(right)) >=
                Math.abs(width(parts[k - 1]) - width(parts[k]))
            )
              break;
            parts[k - 1] = left;
            parts[k] = right;
            a.pop();
          }
        }
        break;
      }
      if (size < 18) throw Error("The text does not fit. Shorten the reviewed title or fact.");
      parts.forEach((s, i) =>
        text(
          x,
          cy + (i - (parts.length - 1) / 2) * size * 1.06 + size * 0.36,
          s,
          size,
          weight,
          "left",
          w,
          color,
          space,
        ),
      );
    }

    const suppressFields =
      m.focus &&
      !m.focus.overlap &&
      m.themes.length === 3 &&
      m.themes.every((a, i) => a.count === m.fields.slices[i]?.count) &&
      m.fields.total === m.withBio;
    const hasTopics = m.topics?.length >= 2;
    const ending =
      m.bottom ||
      (m.reviewed || bioCaption
        ? "teams"
        : finance && rest.length
          ? "milestones"
          : m.fields.diverse && !suppressFields
            ? "fields"
            : hasTopics
              ? "topics"
              : null);
    const rows = m.themes.filter((t) => t.count > 0).slice(0, 3);
    const suffix = m.focus
      ? m.focus.overlap
        ? " · Groups overlap"
        : ""
      : m.overlaps.length
        ? " · Topics overlap"
        : "";
    const hasEnding = ["teams", "topics", "fields", "words"].includes(ending);
    const solo = !finance && !collection && !rest.length && !hasEnding;
    const top = solo ? 1170 : 460;
    rect(0, 0, 1280, top, bg);
    section("Header");
    text(60, 64, m.handle ? "@" + m.handle : "My audience", 29, 640, "left", 350, fg);
    small(464, 62, "X FOLLOWER WRAP", 315, fg);
    right(1220, 63, m.date, 375, fg, 26);
    rule(92, fg);
    row();
    const linked = lead?.work;
    const sub = collection
      ? ranked
        ? lead.work.title
        : ""
      : linked
        ? lead.standalone
          ? Story.measurement(linked)
          : linked.title
        : "";
    const kicker = collection
      ? ranked
        ? Story.measurement(lead.work)
        : ""
      : lead
        ? "Among my followers  /  " + lead.field
        : m.raised
          ? "Company funding"
          : m.aum
            ? "Venture capital"
            : "Teams";
    if (kicker) small(60, 150, kicker.toUpperCase(), 810, fg);
    const head = collection && ranked ? sub : headline;
    const credit = collection && ranked ? headline : sub;
    const end = credit ? 375 : 428;
    const start = kicker ? 167 : 115;
    if (solo) fit(56, 350, head, 1158, 330, 100, 3, fg, 600, -0.055);
    else fit(55, (start + end) / 2, head, 815, end - start, 82, 3, fg, 600, -0.055);
    if (credit) {
      row();
      fit(
        60,
        solo ? 595 : 412,
        credit,
        solo ? 1160 : 830,
        solo ? 112 : 60,
        solo ? 44 : 29,
        2,
        dark ? "#ddd" : grey,
        480,
        -0.02,
      );
    }
    motif(
      c,
      layout,
      solo ? 640 : 1062,
      solo ? 902 : 272,
      solo ? 213 : layout === "science" ? 134 : 157,
      fg,
      bg,
    );
    if (!dark) rule(top, ink);
    const from = num(m.total) + (m.total === 1 ? " follower" : " followers") + " analyzed";
    function audience(y, h) {
      section("Audience percentages");
      text(60, y + 52, from, 31, 570, "left", 555, ink, -0.035);
      if (!rows.length) {
        rule(y + 74, ink);
        return;
      }
      right(
        1220,
        y + 51,
        "Share of " + num(m.withBio) + (m.withBio === 1 ? " bio" : " bios") + suffix,
        610,
        grey,
        25,
      );
      const span = 1200 / rows.length;
      rows.forEach((t, i) => {
        row();
        const x = 60 + span * i;
        text(x - 2, y + 136, percent(t.count, m.withBio), 66, 540, "left", span - 54, ink, -0.056);
        text(x, y + 185, t.label, 30, 500, "left", span - 46);
        rect(x, y + h - 42, span - 45, 8, "#e7e7e7");
        rect(x, y + h - 42, ((span - 45) * t.count) / m.withBio, 8, ink);
      });
      rule(y + h, ink);
    }
    function subject(r) {
      const w = r.work;
      if (!w) return r.field;
      return r.standalone ? w.title : w.title + "  /  " + w.year;
    }
    function creditRow(item, y, h) {
      row();
      const w = item.work;
      if (w) {
        small(60, y + h * 0.35, (item.standalone ? item.group : item.field).toUpperCase(), 262);
        if (w.metric && !Story.mentionsMetric(w)) {
          fit(60, y + h * 0.64, Story.measurement(w), 256, h * 0.46, 32, 2);
        }
        fit(
          344,
          y + h * (item.standalone ? 0.33 : 0.21),
          w.title,
          876,
          h * (item.standalone ? 0.55 : 0.36),
          36,
          2,
        );
        if (!item.standalone)
          fit(344, y + h * 0.56, item.fact, 876, h * 0.36, 30, 2, ink, 490, -0.025);
        fit(
          344,
          y + h * (item.standalone ? 0.76 : 0.86),
          Story.source(w),
          876,
          h * (item.standalone ? 0.42 : 0.25),
          23,
          2,
          grey,
          440,
          -0.01,
        );
      } else {
        small(60, y + h / 2 + 6, subject(item).toUpperCase(), 255);
        fit(344, y + h / 2, item.fact, 876, h * 0.79, 42, 3);
      }
    }
    function notes(y, h) {
      section("Topics in follower bios");
      const raw = ending === "words";
      const words = (raw ? m.words : m.topics).slice(0, 5);
      text(
        60,
        y + 65,
        raw ? "Most common keywords" : "Other interests in their bios",
        37,
        560,
        "left",
        670,
        ink,
        -0.036,
      );
      right(
        1220,
        y + 64,
        raw ? "Share of bios containing each word" : "Share of bios mentioning each topic",
        505,
        grey,
        24,
      );
      const span = 1192 / words.length;
      words.forEach((t, i) => {
        row();
        const x = 60 + i * span;
        text(x, y + h * 0.57, percent(t.count, m.withBio), 50, 530, "left", span - 32, ink, -0.05);
        rect(x, y + h * 0.65, span - 32, 9, "#e5e5e5");
        rect(x, y + h * 0.65, ((span - 32) * t.count) / words[0].count, 9, ink);
        fit(x, y + h * 0.81, t.label, span - 34, 66, 29, 2, ink, 490, -0.018);
      });
    }
    function fields(y, h) {
      section("Field breakdown · pie chart");
      const { slices, total, unknown } = m.fields;
      text(60, y + 53, "Fields in my audience", 36, 560, "left", 660);
      right(1220, y + 52, num(total) + " classified bios · Each counted once", 575, grey, 24);
      const palette = [ink, "#414141", "#707070", "#999", "#bdbdbd", "#dedede"];
      let angle = -tau / 4;
      const radius = Math.min(109, (h - 95) * 0.44);
      const cy = y + 55 + (h - 55) * 0.5;
      slices.forEach(({ label, count }, i) => {
        const end = angle + (tau * count) / total;
        if (c) {
          c.beginPath();
          c.moveTo(190, cy);
          c.arc(190, cy, radius, angle, end);
          c.closePath();
          c.fillStyle = palette[i];
          c.fill();
          c.strokeStyle = paper;
          c.lineWidth = 2;
          c.stroke();
        }
        row();
        const x = 358 + Math.floor(i / 3) * 445,
          yy = cy + ((i % 3) - 1) * Math.min(70, (h - 105) * 0.28) + 8;
        rect(x, yy - 20, 21, 21, palette[i]);
        text(x + 37, yy, label, 28, 470, "left", 241);
        right(x + 410, yy, percent(count, total), 107, ink, 29, 560);
        angle = end;
      });
      if (unknown) {
        row();
        right(
          1220,
          y + h - 7,
          num(unknown) +
            (unknown === 1 ? " unclassified bio excluded" : " unclassified bios excluded"),
          625,
          grey,
          21,
        );
      }
    }
    function teams(y, h) {
      section("Team logos");
      text(60, y + 51, "Where my followers work", 36, 570, "left", 633);
      right(1220, y + 50, bioCaption || "Reviewed affiliations", 455, grey, 24);
      const cols = Math.ceil(m.logos.length / (m.logos.length > 5 ? 2 : 1)),
        lines = Math.ceil(m.logos.length / cols);
      const band = (h - 80) / lines;
      // A standalone grid has more space than one below a funding table.
      // Keep each caption close to the mark even with a single row.
      const scale = Math.min(bioCaption && h > 400 ? 1.55 : 1, band / 125);
      const offset = bioCaption ? Math.min(52 * scale, band * 0.35) : band * 0.35;
      m.logos.forEach((item, i) => {
        row();
        const ncol = Math.min(cols, m.logos.length - Math.floor(i / cols) * cols);
        const x = 640 + ((i % cols) - (ncol - 1) / 2) * Math.min(244, 1195 / ncol);
        const mid = y + 72 + band * (0.5 + Math.floor(i / cols));
        mark(item, x, mid - 14, item.size * scale);
        text(x, mid + offset, item.label, 23, 550, "center", 226);
      });
    }
    function closing(y) {
      if (!hasEnding) return;
      const h = low - y;
      if (ending === "teams") teams(y, h);
      else if (ending === "fields") fields(y, h);
      else notes(y, h);
    }
    function catalog(y, end, list) {
      const w = lead.work;
      const type = w.kind;
      section({ film: "Filmography", song: "Song chart", paper: "Papers and citations" }[type]);
      if (ranked && !lead.standalone && !Story.mentionsMetric(w)) {
        row();
        fit(60, y + 41, lead.fact, 1160, 76, 30, 2, ink, 490);
        y += 84;
        rule(y);
      }
      const slots = end - y - 78;
      const lineMin = list.some((r) => !r.standalone) ? 150 : 115;
      const items = list.slice(
        0,
        Math.max(1, Math.min(5 - Number(ranked), Math.floor(slots / lineMin))),
      );
      const allCount = plan.ordered.length,
        shown = items.length + Number(ranked);
      const name = { film: "Film credits", song: "Songs", paper: "Papers" }[type];
      const column = { film: "Worldwide gross", song: "Chart peak", paper: "Citations" }[type];
      const metric = list.some((t) => t.work.metric);
      small(
        60,
        y + 52,
        (ranked ? "Other " + name.toLowerCase() : name) +
          (shown < allCount ? "    /    Showing " + shown + " of " + allCount + " overall" : ""),
        800,
      );
      right(1220, y + 52, metric ? column : "Year", 330, grey, 24);
      y += 78;
      const gap = (end - y) / items.length;
      items.forEach(({ work, standalone, fact }, i) => {
        row();
        const yy = y + i * gap;
        rule(yy);
        const h = Math.min(235, gap),
          mid = yy + gap / 2;
        const details = [
          metric && work.year,
          (!ranked || type !== "song") && work.context,
          !ranked && work.index,
          !ranked && work.metric && Story.asOf(work),
        ]
          .filter(Boolean)
          .join(" · ");
        const brief = standalone || Story.mentionsMetric(work);
        const a = brief ? 0.59 : 0.39;
        const b = brief ? 0.32 : 0.24;
        const size = gap >= 300 ? 53 : 36;
        fit(60, mid - h * (brief ? 0.14 : 0.27), work.title, 875, h * a, size, 2, ink, 550, -0.032);
        if (!brief) fit(60, mid + h * 0.1, fact, 875, h * 0.33, 29, 2, ink, 460, -0.02);
        fit(60, mid + h * (brief ? 0.32 : 0.4), details, 875, h * b, 24, 2, grey, 440, -0.012);
        const value = !metric
          ? String(work.year)
          : type === "paper" && work.metric
            ? num(work.value)
            : work.metric || "Unavailable";
        const width = 235;
        right(1220, mid + 12, value, width, ink, metric && work.metric ? 47 : 30, 550);
        if (ranked && type !== "song" && w.value > 0) {
          rect(1220 - width, mid + 36, width, 7, "#eee");
          rect(1220 - width, mid + 36, (width * work.value) / w.value, 7, ink);
        }
      });
      rule(end, ink);
    }

    function capital(y, h) {
      const n = m.founders.length;
      const split = n && m.aum;
      const left = split ? 606 : 60;
      const w = 1220 - left;
      const room = Math.min(h, 490);
      const start = y + (h - room) / 2;
      // Bound the *whole* last row by the subtotal rule. A linked credit
      // above the table reduces the available height by another 76 pixels.
      const subtotal = n && (m.companyCount > n || lead);
      const compact = room < 430;
      const totalY = start + room - (compact ? 21 : 30);
      const divider = totalY - (compact ? 47 : 49);
      if (n) {
        section("Company funding");
        text(
          left,
          start + (compact ? 43 : 56),
          n === 5 ? "Top five founders among those checked" : "Founders checked",
          split ? 27 : 32,
          570,
          "left",
          w - 110,
        );
        right(1220, start + (compact ? 42 : 55), "Funding", 96, grey, 23);
        const top = start + (compact ? 64 : 82);
        const end = subtotal ? divider : start + room - 20;
        const rh = Math.min(65, (end - top) / n);
        m.founders.forEach((a, i) => {
          row();
          const yy = top + rh * i;
          const baseline = yy + rh / 2 + 10;
          rect(left, yy, w, 1.35, hair);
          label(left, baseline, String(i + 1).padStart(2, "0"), 42, grey, 22);
          text(left + 60, baseline, a.label, 29, 490, "left", w - 225);
          right(1220, baseline, a.value, 156, ink, 30, 580);
        });
      }
      if (m.aum) {
        section("Venture capital");
        const { partners, directors } = m.investmentRoles;
        const roles = [
          partners && num(partners) + (partners === 1 ? " partner" : " partners"),
          directors &&
            num(directors) + (directors === 1 ? " managing director" : " managing directors"),
        ]
          .filter(Boolean)
          .join(" and ");
        const w = split ? 495 : 1160;
        rect(60, start + 22, w, room - 44, ink);
        small(92, start + 82, "VENTURE CAPITAL", w - 66, paper);
        row();
        if (n || lead) {
          text(88, start + room * 0.46, m.aum, 83, 530, "left", w - 56, paper, -0.056);
          row();
          label(
            92,
            start + room * 0.58,
            "managed by " + num(m.firms) + (m.firms === 1 ? " VC firm" : " VC firms"),
            w - 64,
            "#ddd",
            27,
          );
        }
        row();
        fit(
          92,
          start + room * (n || lead ? 0.78 : 0.54),
          roles + (partners + directors === 1 ? " follows me" : " follow me"),
          w - 66,
          116,
          n ? 31 : 61,
          3,
          paper,
          470,
          -0.025,
        );
      }
      if (subtotal) {
        section("Funding subtotal");
        row();
        rect(left, divider, w, 2, ink);
        text(
          left,
          totalY,
          n === 5 ? "Top five combined" : "Total raised",
          30,
          590,
          "left",
          w - 180,
        );
        right(1220, totalY, m.raised, 175, ink, 36, 620);
      }
    }

    function feature(y, h, items) {
      if (!items.length) return;
      section("Featured achievements");
      const cols =
        items.length === 2 && !items.some((r) => r.work) && ["studio", "feature"].includes(layout);
      if (cols) {
        const inverse = layout === "studio";
        if (inverse) rect(0, y, 1280, h, ink);
        rect(640, y + 44, 1.5, h - 88, inverse ? "#777" : hair);
        items.forEach((item, i) => {
          if (i) row();
          const x = 60 + 622 * i,
            clr = inverse ? paper : ink;
          small(x, y + 78, item.field.toUpperCase(), 540, clr);
          rect(x, y + 110, 44, 4, clr);
          row();
          fit(
            x,
            y + (h + 107) / 2,
            item.fact,
            538,
            Math.min(277, h - 148),
            47,
            5,
            clr,
            520,
            -0.038,
          );
        });
      } else {
        const each = h / items.length;
        items.forEach((item, i) => {
          const mid = y + (i + 0.5) * each;
          if (i) rule(y + each * i);
          if (layout === "science" && !item.work && each > 215) {
            row();
            small(60, mid - 58, item.field.toUpperCase(), 452);
            fit(60, mid + 31, item.fact, 905, each * 0.63, 48, 2);
            // Show an actual part-to-whole example only for a stated, bounded ratio.
            const ratio = item.fact.match(/\b(\d{1,3}) of (\d{1,3})\b/);
            if (ratio && +ratio[2] === 100 && +ratio[1] <= 100) {
              for (let i = 0; i < 100; i++)
                rect(
                  1036 + 18 * (i % 10),
                  mid - 87 + Math.floor(i / 10) * 18,
                  13,
                  13,
                  i < +ratio[1] ? ink : "#ddd",
                );
            } else if (c) {
              c.save();
              c.strokeStyle = ink;
              c.lineWidth = 2;
              for (let j = 0; j < 12; j++) {
                c.beginPath();
                c.ellipse(1120, mid, 91 - j * 6, 59 - j * 4, j * 0.13, 0, tau);
                c.stroke();
              }
              c.restore();
            }
          } else creditRow(item, mid - each / 2, each);
        });
      }
      rule(y + h, ink);
    }

    // Place the role comparison where it complements the story. Evidence-heavy
    // editions use the lower edge for it, leaving room for publication details.
    const back =
      !finance &&
      (collection ||
        !hasEnding ||
        (layout === "science" && ending === "topics" && !m.bottom && rest.length > 0));
    const headContext = linked && (!collection || ranked);
    let y = top;
    if (headContext) {
      section("Credit");
      rect(0, y, 1280, 76, dark ? "#eee" : ink);
      const desc = [
        !collection &&
          !lead.standalone &&
          !Story.mentionsMetric(linked) &&
          Story.measurement(linked),
        linked.context,
        linked.year,
        linked.index,
        linked.metric &&
          (collection ||
            lead.standalone ||
            (!lead.fact.includes(linked.asOf) && !lead.fact.includes(Story.asOf(linked)))) &&
          "As of " + Story.asOf(linked),
      ]
        .filter(Boolean)
        .join("  ·  ");
      fit(60, y + 38, desc, 1160, 66, 26, 2, dark ? ink : paper, 460, -0.015);
      y += 76;
    }
    if (!back) {
      audience(y, 244);
      y += 244;
    }
    const low = back ? 1268 : 1520;
    const body = finance || rest.length;
    const list = collection && !ranked ? [lead, ...rest] : rest;
    const useEnding = !!(m.bottom || bioCaption);
    const priority = (collection || list.length >= 3) && !useEnding && !finance;
    const close = hasEnding && !priority && (!back || useEnding);
    const bottomY = close ? (body ? low - (back ? 295 : 354) : y + 28) : low;
    if (finance) {
      const extra = ending === "milestones" && rest.length ? Math.min(338, rest.length * 150) : 0;
      capital(y, bottomY - y - extra);
      rule(bottomY, ink);
      if (extra) feature(bottomY - extra, extra, rest.slice(0, 3));
    } else if (collection) {
      catalog(y, bottomY, list);
    } else if (body) {
      const max = Math.min(4, Math.max(2, Math.floor((bottomY - y) / 153)));
      feature(y, bottomY - y, rest.slice(0, max));
    }
    if (close) closing(bottomY);
    if (back) audience(1268, 244);
    const showBioLogos = close && ending === "teams" && bioCaption;
    section("Footnote");
    rule(1540);
    label(
      60,
      1580,
      m.demo
        ? "Fictional data for illustration. No real follower relationships or financial claims."
        : m.capitalNote ||
            (m.employer || showBioLogos
              ? (showBioLogos && m.hasReviewedRoles
                  ? "Workplaces come from bios and reviewed roles."
                  : finance
                    ? "Workplaces are self-reported."
                    : "Workplaces are self-reported in public bios.") +
                (finance ? " Funding is rounded. Disclosure dates vary." : "") +
                " A follow implies no endorsement."
              : finance
                ? "Financial disclosures may cover different dates. Amounts are rounded. A follow implies no endorsement."
                : "Based on follower bios and reviewed public sources. A follow does not imply endorsement."),
      1160,
      grey,
      21,
    );
  }
  const api = { paint };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.WrapPoster = api;
})();
