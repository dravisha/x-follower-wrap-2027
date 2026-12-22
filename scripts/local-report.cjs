// Lay out report.js's print sheets on US Letter without a browser or a network.
const path = require("node:path");
const { buffer } = require("node:stream/consumers");
const { sheets } = require("../report");

const ink = "#111",
  muted = "#555",
  white = "#fff";
const left = 40,
  width = 532;

function drawMark(doc, { mark, png }, center, y, height) {
  if (png) {
    const width = 1.45 * height;
    doc.image(Buffer.from(png.split(",")[1], "base64"), center - width / 2, y, {
      fit: [width, height],
      align: "center",
      valign: "center",
    });
    return;
  }
  const [x0, y0, x1, y1] = mark.bounds;
  const scale = Math.min(height / (y1 - y0), (1.45 * height) / (x1 - x0));
  doc
    .save()
    .translate(center, y + height / 2)
    .scale(scale)
    .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  for (const [op, ...args] of mark.commands) {
    if (op === "curveTo") doc.bezierCurveTo(...args);
    else if (op === "close") doc.closePath();
    else doc[op](...args);
  }
  doc.fill(ink, mark.fillMode === 0 ? "even-odd" : "non-zero").restore();
}

// Measure before drawing so long labels can wrap, never bleed into adjacent
// columns or push the footer off the page. Try progressively tighter spacing.
function layout(doc, font, sheet, room) {
  const draw = [];
  const size = 10 + room * 3,
    small = 9 + room * 1.8,
    large = 24 + room * 16;
  const gap = 9 + room * 25,
    pad = 6 + room * 14,
    row = 17 + room * 18;
  const research = sheet.className.includes("research");
  const rect = (x, y, w, h, color) => () => doc.rect(x, y, w, h).fill(color);
  const rule = (y, color = ink, h = 0.65) => draw.push(rect(left, y, width, h, color));

  function text(node, x, y, w, pt = size, weight = 400, color = ink, align = "left") {
    const str = node.text.normalize("NFC").replace(/\s+/g, " ");
    if ([...str].some((c) => !font.hasGlyphForCodePoint(c.codePointAt(0))))
      throw Error(
        "The bundled PDF font cannot display some characters. Print the report in Chrome or Edge.",
      );
    const set = () => doc.font(String(weight)).fontSize(pt);
    const options = {
      width: w,
      align,
      characterSpacing: -pt * (pt > 20 ? 0.052 : pt > 14 ? 0.03 : 0.012),
    };
    const height = set().heightOfString(str, options);
    draw.push(() => set().fillColor(color).text(str, x, y, options));
    return height;
  }

  function metrics(cells, y, dark) {
    const x = dark ? left + 16 : left;
    const col = (width - 2 * (x - left) + 20) / cells.length;
    let end = y;
    cells.forEach(({ children: [amount, label, note] }, i) => {
      const start = x + i * col;
      let top = y + text(amount, start, y, col - 20, large, 530, dark ? white : ink);
      top +=
        text(
          label,
          start,
          top + 3,
          col - 20,
          dark ? size : size * 1.1,
          dark ? 400 : 600,
          dark ? white : ink,
        ) + 3;
      if (note) top += text(note, start, top + 3, col - 20, small, 400, muted) + 3;
      end = Math.max(end, top);
    });
    for (let i = 1; i < cells.length; i++)
      draw.push(rect(x + i * col - 10, y, 0.6, end - y, dark ? "#777" : "#ccc"));
    return end;
  }

  function tableLine(node, y, dark) {
    const c = node.children,
      type = node.className,
      key = type.endsWith("key");
    const x = dark ? left + 16 : left,
      w = width - 2 * (x - left);
    const color = key ? (dark ? "#ccc" : muted) : dark ? white : ink;
    const pt = key ? small : size;
    const space = key ? 0 : 2 + room * 4;
    if (!key) draw.push(rect(x, y, w, 0.6, dark ? "#666" : "#ccc"));
    const top = y + space;
    const cell = (i, at, span, weight = 400, align = "left", s = pt, fill = color) =>
      text(c[i], x + at, top, span, s, weight, fill, align);
    let h;
    if (type.startsWith("chart-row")) {
      const word = 160;
      h = Math.max(
        cell(0, 0, word - 8),
        cell(c.length - 2, w - 137, 72, 400, "right"),
        cell(c.length - 1, w - 60, 60, key ? 400 : 600, "right"),
      );
      if (!key)
        draw.push(
          rect(
            x + word,
            top + pt * 0.35,
            ((w - word - 143) * c[1].value) / c[1].max,
            pt * 0.52,
            ink,
          ),
        );
    } else if (type.startsWith("compare")) {
      function rate(i, at) {
        if (key) return cell(i, at, 104, 400, "right");
        const [share, count] = c[i].children;
        const high = text(share, x + at, top, 104, pt * 1.3, 530, white, "right");
        return high + text(count, x + at, top + high, 104, small, 400, "#ccc", "right");
      }
      h = Math.max(cell(0, 0, 129), cell(1, 138, 132), rate(2, w - 218), rate(3, w - 104));
    } else if (type === "credit") {
      h = Math.max(cell(0, 0, 125, 600), cell(1, 137, w - 137));
    } else if (type === "funding") {
      const s = research ? pt * 1.13 : pt;
      h = Math.max(
        cell(0, 0, 25, 400, "left", small, muted),
        cell(1, 32, w - 150, 400, "left", s),
        cell(2, w - 110, 110, 600, "right", s),
      );
    } else if (type === "confirmed") {
      h = Math.max(cell(0, 0, w * 0.46), cell(1, w * 0.48, w * 0.52, 400, "right"));
    } else throw Error("Unknown report row.");
    return y + (key ? h + 5 : Math.max(row, h + 2 * space));
  }

  function marks({ children: cells, columns }, y) {
    const col = width / columns,
      h = 16 + 10 * room;
    for (let i = 0; i < cells.length; i += columns) {
      const top = y;
      const cellsInRow = cells.slice(i, i + columns);
      const start = left + (width - cellsInRow.length * col) / 2;
      const labels = cellsInRow.map((cell, j) => {
        const at = start + j * col;
        draw.push(() => drawMark(doc, cell, at + col / 2, top, h));
        return text(cell.children[0], at + 2, top + h + 5, col - 4, small, 530, ink, "center");
      });
      y += h + 5 + Math.max(...labels) + (i + columns < cells.length ? pad : 0);
    }
    return y;
  }

  let y = 57,
    first = true;
  for (const node of sheet.children) {
    const [a, b] = node.children;
    const type = node.className;
    if (node.tag === "header" || node.tag === "footer") {
      const header = node.tag === "header";
      const top = header ? 32 : 748,
        pt = header ? 10.5 : 9.4;
      const weight = header ? 600 : 400,
        color = header ? ink : muted;
      const right = header ? 170 : 60;
      text(a, left, top, width - right - 8, pt, weight, color);
      text(b, left + width - right, top, right, pt, weight, color, "right");
      rule(header ? 56 : 737, header ? ink : "#777", header ? 1.4 : 0.6);
    } else if (node.tag === "h1") {
      y += gap * 0.85;
      y += text(node, left, y, width, large + 5, 700);
    } else if (node.tag === "p") {
      y += type === "lead" ? 4 : pad * 0.52;
      y += text(
        node,
        left,
        y,
        width,
        type === "note" ? small : size * 1.1,
        400,
        type === "note" ? muted : "#333",
      );
    } else {
      y += gap;
      const dark = type.startsWith("band"),
        start = y,
        index = draw.length;
      if (dark) y += pad;
      else if (first || type === "chart") {
        rule(y);
        y += pad;
      }
      if (node.tag === "section") first = false;
      if (type === "band totals") y = metrics(node.children, y, true);
      else
        for (const child of node.children) {
          if (child.className === "heading") {
            const [title, note] = child.children;
            const x = left + (dark ? 16 : 0);
            const right = note ? doc.font("400").fontSize(small).widthOfString(note.text) + 2 : 0;
            const h = text(
              title,
              x,
              y,
              width - (dark ? 32 : right + 10),
              size * 1.44,
              600,
              dark ? white : ink,
            );
            if (note)
              text(note, left + width - right, y + size * 0.5, right, small, 400, muted, "right");
            y += h + pad * 0.55;
          } else if (child.className === "groups") y = metrics(child.children, y, false);
          else if (child.className === "marks") y = marks(child, y);
          else if (child.tag === "p") y += text(child, left, y, width, size * 1.1);
          else y = tableLine(child, y, dark);
        }
      if (dark) {
        y += pad;
        draw.splice(index, 0, rect(left, start, width, y - start, ink));
      }
    }
  }
  return { bottom: y, draw };
}

async function localReport(m) {
  const { default: PDFDocument } = await import("pdfkit");
  const { openSync } = await import("fontkit");
  const font = openSync(path.join(__dirname, "../assets/inter.woff2"));
  const Title = m.demo ? "X Follower Wrap | Fictional demo" : "X Follower Wrap";
  const doc = new PDFDocument({ size: "LETTER", margin: 0, autoFirstPage: false, info: { Title } });
  for (const wght of [400, 530, 600, 700]) {
    // Instantiate each variable weight so fontkit subsets the decoded WOFF2
    // outlines. Distinct names keep PDFKit from reusing one face for all four.
    const face = font.getVariation({ wght });
    Object.defineProperty(face, "postscriptName", { value: "Inter-" + wght });
    doc.registerFont(String(wght), face);
  }
  for (const sheet of sheets(m)) {
    doc.addPage();
    let plan;
    for (let step = 10; step >= 0; step--) {
      plan = layout(doc, font, sheet, step / 10);
      if (plan.bottom <= 725) break;
    }
    if (plan.bottom > 725)
      throw Error("Report page too large. Shorten long detail labels and retry.");
    for (const paint of plan.draw) paint();
  }
  doc.end();
  return buffer(doc);
}

module.exports = { localReport };
