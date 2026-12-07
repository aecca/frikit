import { encodeBytes } from "~/lib/base64";
import { type Family, substitute } from "./fonts";
import type { Across, Anchor, Block, Border, Borders, Cell, Down, Figure, Font, Frame, ImageRun, Paragraph, Run, Table, TabStop, TextRun } from "./model";

export type Face = { family: Family | "dingbats"; bold: boolean; italic: boolean; size: number };

export type Measure = (text: string, face: Face) => number;

export type PageBox = { width: number; height: number; top: number; right: number; bottom: number; left: number };

export type HtmlOptions = {
  measure: Measure;
  tab: number;
  page?: number;
  pages?: number;
  breaks?: ReadonlySet<number>;
  ids?: boolean;
  heights?: (html: string, count: number) => number[] | undefined;
};

export type Anchored = { id: string; anchor: Anchor; indent: number };

export type Framed = { id: string; frame: Frame; width: number };

export type Frames = { html: string; width: number; list: Framed[] };

type Group = { id: string; frame: Frame; paragraphs: Paragraph[] };

type TabRun = Extract<Run, { kind: "tab" }>;

type Built = { cell: Cell; inner: number; parts: string[] };

const families: Record<Face["family"], string> = { sans: "sans-serif", serif: "serif", mono: "monospace", dingbats: "ZapfDingbats" };

const dingbats = /[\u2460-\u2469\u25a0\u25b2\u25bc\u25c6\u25cf\u25d7\u2605\u260e\u261b\u261e\u2660-\u2667\u2701-\u27bf]/;

const swaps: Record<string, { text: string; scale: number; dingbat: boolean }> = {
  "\u25e6": { text: "o", scale: 0.8, dingbat: false },
  "\u25cb": { text: "o", scale: 1, dingbat: false },
  "\u29be": { text: "o", scale: 1, dingbat: false },
  "\u2043": { text: "\u2013", scale: 1, dingbat: false },
  "\u2610": { text: "\u25a1", scale: 1, dingbat: false },
  "\u25aa": { text: "\u25a0", scale: 0.7, dingbat: true },
  "\u25fe": { text: "\u25a0", scale: 0.7, dingbat: true },
  "\u25fc": { text: "\u25a0", scale: 1, dingbat: true },
  "\u2b1b": { text: "\u25a0", scale: 1, dingbat: true },
  "\u25d8": { text: "\u25a0", scale: 1, dingbat: true },
  "\u29bf": { text: "\u25cf", scale: 1, dingbat: true },
  "\u2611": { text: "\u2714", scale: 1, dingbat: true },
  "\u2705": { text: "\u2714", scale: 1, dingbat: true },
  "\u2612": { text: "\u2718", scale: 1, dingbat: true },
  "\u274c": { text: "\u2718", scale: 1, dingbat: true },
  "\u2606": { text: "\u2729", scale: 1, dingbat: true },
  "\u2b50": { text: "\u2605", scale: 1, dingbat: true },
  "\u2023": { text: "\u27a4", scale: 0.7, dingbat: true },
  "\u25b8": { text: "\u27a4", scale: 0.7, dingbat: true },
  "\u25ba": { text: "\u27a4", scale: 1, dingbat: true },
  "\u25b6": { text: "\u27a4", scale: 1, dingbat: true },
  "\u21e8": { text: "\u2794", scale: 1, dingbat: true },
};

type Piece = { text: string; face: Face };

const mimes: Record<ImageRun["type"], string> = { png: "image/png", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", tiff: "image/tiff" };

const sides = ["top", "right", "bottom", "left"] as const;

const scriptScale = 0.65;

const blankFace: Face = { family: "sans", bold: false, italic: false, size: 1 };

const pageBreak = '<div style="page-break-after:always"></div>';

const sheet = "body{margin:0}p{margin:0}table{border-spacing:0}";

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function pt(value: number) {
  return `${round(value)}pt`;
}

export function faceOf(font: Font, script?: TextRun["script"]): Face {
  const { family, scale } = substitute(font.name);
  return { family, bold: font.bold, italic: font.italic, size: round(font.size * scale * (script ? scriptScale : 1)) };
}

function lineOf(font: Font) {
  return substitute(font.name).line * font.size;
}

export function fontCss(face: Face) {
  return `font-family:${families[face.family]};font-size:${pt(face.size)};font-weight:${face.bold ? "bold" : "normal"};font-style:${face.italic ? "italic" : "normal"}`;
}

export function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sameFace(a: Face, b: Face) {
  return a.family === b.family && a.bold === b.bold && a.italic === b.italic && a.size === b.size;
}

export function pieces(text: string, face: Face): Piece[] {
  const result: Piece[] = [];
  for (const char of text) {
    const swap = swaps[char];
    const dingbat = swap ? swap.dingbat : dingbats.test(char);
    const size = swap ? round(face.size * swap.scale) : face.size;
    const piece: Piece = { text: swap?.text ?? char, face: dingbat ? { family: "dingbats", bold: false, italic: false, size } : { ...face, size } };
    const last = result[result.length - 1];
    if (last && sameFace(last.face, piece.face)) last.text += piece.text;
    else result.push(piece);
  }
  return result;
}

function keepSpaces(text: string, start: boolean) {
  const kept = text.replace(/ {2,}/g, (spaces) => ` ${"\u00a0".repeat(spaces.length - 1)}`);
  return start ? kept.replace(/^ /, "\u00a0") : kept;
}

function borderCss(border: Border) {
  return `${pt(border.width)} ${border.style} #${border.color}`;
}

function bordersCss(borders: Borders) {
  return sides.flatMap((side) => {
    const border = borders[side];
    return border ? [`border-${side}:${borderCss(border)}`] : [];
  });
}

export function acrossOf(x: Across, width: number, page: PageBox, indent = 0) {
  const [start, end] =
    x.from === "page"
      ? [0, page.width]
      : x.from === "leftMargin"
        ? [0, page.left]
        : x.from === "rightMargin"
          ? [page.width - page.right, page.width]
          : x.from === "character"
            ? [page.left + indent, page.width - page.right]
            : [page.left, page.width - page.right];
  if (x.align === "left") return start;
  if (x.align === "center") return (start + end - width) / 2;
  if (x.align === "right") return end - width;
  return start + x.offset;
}

export function downOf(y: Down, height: number, page: PageBox, anchor: number) {
  if (y.from === "paragraph") return anchor + (y.align ? 0 : y.offset);
  const [start, end] =
    y.from === "page" ? [0, page.height] : y.from === "topMargin" ? [0, page.top] : y.from === "bottomMargin" ? [page.height - page.bottom, page.height] : [page.top, page.height - page.bottom];
  if (y.align === "top") return start;
  if (y.align === "center") return (start + end - height) / 2;
  if (y.align === "bottom") return end - height;
  return start + y.offset;
}

export function documentHtml(body: string, margins: number[] = [0, 0, 0, 0]) {
  return `<!DOCTYPE html><html><head><style>@page{margin:${margins.map(pt).join(" ")}}${sheet}</style></head><body>${body}</body></html>`;
}

function imageHtml(image: ImageRun) {
  return `<img src="${encodeBytes(image.data, "dataUrl", mimes[image.type])}" style="width:${pt(image.width)};height:${pt(image.height)}"/>`;
}

function decimalAt(text: string) {
  const match = /[.,](?=\d+\D*$)/.exec(text);
  return match ? match.index : text.length;
}

function sameFrame(a: Frame, b: Frame) {
  return JSON.stringify(a) === JSON.stringify(b);
}

class Writer {
  readonly anchors: Anchored[] = [];
  private readonly blank: number;
  private readonly groups: Group[] = [];
  private spots = 0;

  constructor(
    private readonly options: HtmlOptions,
    private readonly page: PageBox,
  ) {
    this.blank = options.measure("\u00a0", blankFace) || 0.278;
  }

  blocks(blocks: Block[], width: number, top: boolean) {
    return this.parts(blocks, width, top).join("");
  }

  frames(width: number): Frames | undefined {
    if (this.groups.length === 0) return undefined;
    const list = this.groups.map((group): Framed => ({ id: group.id, frame: group.frame, width: group.frame.width ?? width }));
    const body = list
      .map((framed, at) => {
        const inner = this.blocks(this.groups[at].paragraphs, framed.width, false);
        return `${at > 0 ? pageBreak : ""}<table style="border-collapse:collapse;width:${pt(framed.width)}"><tr><td style="width:${pt(framed.width)};padding:0">${inner}</td></tr></table><div id="e${at}"></div>`;
      })
      .join("");
    return { html: documentHtml(body), width: Math.max(...list.map((framed) => framed.width)), list };
  }

  private parts(blocks: Block[], width: number, top: boolean) {
    let after = 0;
    let open: Group | undefined;
    return blocks.map((block, index) => {
      if (top && block.kind === "paragraph" && block.frame) {
        if (open && sameFrame(open.frame, block.frame)) {
          open.paragraphs.push(block);
          return "";
        }
        open = { id: `g${this.groups.length}`, frame: block.frame, paragraphs: [block] };
        this.groups.push(open);
        return `<div id="${open.id}"></div>`;
      }
      open = undefined;
      let html = "";
      if (top && this.options.breaks?.has(index)) {
        html += pageBreak;
        after = 0;
      }
      const id = top && this.options.ids ? ` id="b${index}"` : "";
      if (block.kind === "pageBreak") {
        if (top) html += pageBreak;
        after = 0;
      } else if (block.kind === "paragraph") {
        const last = !top && index === blocks.length - 1;
        html += this.paragraph(block, after + block.before, last ? block.after : 0, id);
        after = block.after;
      } else if (block.kind === "figure") {
        html += this.figure(block, width, after, top, id);
        after = block.after;
      } else {
        html += this.table(block, width, after, id);
        after = 0;
      }
      return html;
    });
  }

  private paragraph(paragraph: Paragraph, before: number, after: number, id: string) {
    const mark = faceOf(paragraph.font);
    const { borders } = paragraph;
    let left = paragraph.left;
    let right = paragraph.right;
    const padding = [0, 0, 0, 0];
    if (borders.top) padding[0] = borders.top.space;
    if (borders.right) {
      padding[1] = borders.right.space;
      right -= borders.right.space + borders.right.width;
    }
    if (borders.bottom) padding[2] = borders.bottom.space;
    if (borders.left) {
      padding[3] = borders.left.space;
      left -= borders.left.space + borders.left.width;
    }
    const spot = this.spot(paragraph);
    const { html, indent } = this.inline(paragraph);
    const style = [
      fontCss(mark),
      `margin:${pt(before)} ${pt(right)} ${pt(after)} ${pt(left)}`,
      `line-height:${pt(this.lineHeight(paragraph))}`,
      `text-align:${paragraph.align}`,
    ];
    if (indent) style.push(`text-indent:${pt(indent)}`);
    if (padding.some(Boolean)) style.push(`padding:${padding.map(pt).join(" ")}`);
    style.push(...bordersCss(borders));
    if (paragraph.shade) style.push(`background-color:#${paragraph.shade}`);
    return `<p${id} style="${style.join(";")}">${spot}${html || "\u00a0"}</p>`;
  }

  private spot(paragraph: Paragraph) {
    if (!paragraph.anchors || paragraph.anchors.length === 0) return "";
    const id = `f${this.spots}`;
    this.spots += 1;
    for (const anchor of paragraph.anchors) this.anchors.push({ id, anchor, indent: paragraph.left });
    return `<span id="${id}"></span>`;
  }

  private figure(figure: Figure, width: number, before: number, top: boolean, id: string) {
    const { image } = figure;
    const wanted = top ? acrossOf(figure.x, image.width, this.page) - this.page.left : figure.x.align ? 0 : figure.x.offset;
    const left = Math.min(Math.max(0, wanted), Math.max(0, width - image.width));
    return `<p${id} style="margin:${pt(before + figure.before)} 0 0 ${pt(left)}">${imageHtml(image)}</p>`;
  }

  private lineHeight(paragraph: Paragraph) {
    const texts = paragraph.runs.filter((run): run is TextRun => run.kind === "text");
    let natural = texts.length > 0 ? Math.max(...texts.map((run) => lineOf(run.font))) : lineOf(paragraph.font);
    if (paragraph.marker) natural = Math.max(natural, lineOf(paragraph.marker.font));
    const { line } = paragraph;
    if (line.rule === "exact") return line.value;
    if (line.rule === "atLeast") return Math.max(line.value, natural);
    return natural * line.value;
  }

  private inline(paragraph: Paragraph) {
    const { measure } = this.options;
    let indent = paragraph.firstLine;
    let x = paragraph.left + paragraph.firstLine;
    let first = true;
    let start = true;
    let html = "";
    const { marker } = paragraph;
    if (marker) {
      const face = faceOf(marker.font);
      const size = this.width(marker.text, face);
      const shift = marker.align === "right" ? size : marker.align === "center" ? size / 2 : 0;
      indent -= shift;
      x += size - shift;
      html += this.spans(marker.text, face, marker.color ? [`color:#${marker.color}`] : []);
      start = false;
      if (marker.gap === "space") {
        html += this.space(Math.max(measure(" ", face), 1));
        x += measure(" ", face);
      } else if (marker.gap === "tab") {
        const stop = this.stop(paragraph, x, true);
        html += this.space(stop.at - x);
        x = stop.at;
      }
    }
    const { runs } = paragraph;
    runs.forEach((run, index) => {
      if (run.kind === "text") {
        const text = this.textOf(run);
        html += this.text(run, text, start);
        x += this.width(text, faceOf(run.font, run.script));
        start = false;
      } else if (run.kind === "image") {
        html += imageHtml(run);
        x += run.width;
        start = false;
      } else if (run.kind === "break") {
        html += "<br/>";
        x = paragraph.left;
        first = false;
        start = true;
      } else {
        const stop = this.stop(paragraph, x, first);
        const segment = this.segment(runs, index + 1);
        const anchor = stop.align === "right" ? segment.width : stop.align === "center" ? segment.width / 2 : stop.align === "decimal" ? segment.decimal : 0;
        const gap = stop.align === "left" ? stop.at - x : Math.max(stop.at - anchor - x, measure(" ", faceOf(run.font)));
        html += this.fill(stop.align === "left" ? gap : gap - 1, run, stop.leader);
        x += gap;
        start = false;
      }
    });
    return { html, indent };
  }

  private textOf(run: TextRun) {
    if (run.field === "page" && this.options.page !== undefined) return String(this.options.page);
    if (run.field === "pages" && this.options.pages !== undefined) return String(this.options.pages);
    return run.text;
  }

  private text(run: TextRun, text: string, start: boolean) {
    const style: string[] = [];
    if (run.color) style.push(`color:#${run.color}`);
    if (run.highlight) style.push(`background-color:#${run.highlight}`);
    const decorations = [run.underline && "underline", run.strike && "line-through"].filter(Boolean);
    if (decorations.length > 0) style.push(`text-decoration:${decorations.join(" ")}`);
    if (run.script) style.push(`vertical-align:${run.script}`);
    return this.spans(keepSpaces(text, start), faceOf(run.font, run.script), style);
  }

  private spans(text: string, face: Face, style: string[]) {
    return pieces(text, face)
      .map((piece) => `<span style="${[fontCss(piece.face), ...style].join(";")}">${escape(piece.text)}</span>`)
      .join("");
  }

  private width(text: string, face: Face) {
    return pieces(text, face).reduce((sum, piece) => sum + this.options.measure(piece.text, piece.face), 0);
  }

  private stop(paragraph: Paragraph, x: number, first: boolean): TabStop {
    const custom = paragraph.tabs.find((stop) => stop.at > x + 0.01);
    const hanging = first && paragraph.firstLine < 0 && paragraph.left > x + 0.01 ? paragraph.left : undefined;
    if (hanging !== undefined && (!custom || hanging < custom.at)) return { at: hanging, align: "left", leader: "" };
    if (custom) return custom;
    const tab = this.options.tab > 0 ? this.options.tab : 36;
    return { at: (Math.floor(x / tab + 1e-6) + 1) * tab, align: "left", leader: "" };
  }

  private segment(runs: Run[], from: number) {
    let width = 0;
    let decimal: number | undefined;
    for (let index = from; index < runs.length; index += 1) {
      const run = runs[index];
      if (run.kind === "tab" || run.kind === "break") break;
      if (run.kind === "image") width += run.width;
      else {
        const text = this.textOf(run);
        const face = faceOf(run.font, run.script);
        if (decimal === undefined) {
          const at = decimalAt(text);
          if (at < text.length) decimal = width + this.width(text.slice(0, at), face);
        }
        width += this.width(text, face);
      }
    }
    return { width, decimal: decimal ?? width };
  }

  private fill(gap: number, run: TabRun, leader: string) {
    if (gap <= 0) return "";
    const char = leader || (run.underline ? "_" : "");
    if (!char) return this.space(gap);
    const face = faceOf(run.font);
    const size = this.options.measure(char, face);
    const count = size > 0 ? Math.floor(gap / size) : 0;
    return this.space(gap - count * size) + (count > 0 ? `<span style="${fontCss(face)}">${escape(char.repeat(count))}</span>` : "");
  }

  private space(width: number) {
    const count = Math.floor(width / this.blank);
    return count > 0 ? `<span style="${fontCss(blankFace)}">${"\u00a0".repeat(count)}</span>` : "";
  }

  private table(table: Table, width: number, before: number, id: string) {
    const natural = table.columns.reduce((sum, column) => sum + column, 0);
    const fit = natural > width && width > 0 ? width / natural : 1;
    const total = natural * fit;
    const left = table.align === "center" ? Math.max(0, (width - total) / 2) : table.align === "right" ? Math.max(0, width - total) : fit < 1 ? 0 : table.indent;
    const spanned = table.rows.some((row) => row.cells.some((cell) => cell.rowSpan > 1));
    let html = `<table${id} style="border-collapse:collapse;margin:${pt(before)} 0 0 ${pt(left)};width:${pt(total)}">`;
    table.rows.forEach((row, index) => {
      const built = row.cells.map((cell): Built => {
        const inner = Math.max(1, cell.width * fit - cell.padding[1] - cell.padding[3]);
        return { cell, inner, parts: this.parts(cell.blocks, inner, false).filter(Boolean) };
      });
      const padding = Math.max(0, ...row.cells.map((cell) => cell.padding[0] + cell.padding[2]));
      const lines = Math.max(0, ...row.cells.map((cell) => (cell.borders.bottom?.width ?? 0) + (index === 0 ? (cell.borders.top?.width ?? 0) : 0)));
      const height = row.height ? Math.max(0, row.height - padding - lines) : 0;
      html += (!spanned && !row.whole && this.split(built, height)) || this.row(built, height);
    });
    return `${html}</table>`;
  }

  private row(built: Built[], height: number) {
    const cells = built.map(({ cell, inner, parts }) => this.cell(cell, inner, cell.padding, cell.borders, parts.join("") || "\u00a0"));
    return `${height > 0 ? `<tr style="height:${pt(height)}">` : "<tr>"}${cells.join("")}</tr>`;
  }

  private cell(cell: Cell, inner: number, padding: number[], borders: Borders, content: string) {
    const style = [`width:${pt(inner)}`, `padding:${padding.map(pt).join(" ")}`, `vertical-align:${cell.valign}`, ...bordersCss(borders)];
    if (cell.shade) style.push(`background-color:#${cell.shade}`);
    const span = `${cell.span > 1 ? ` colspan="${cell.span}"` : ""}${cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : ""}`;
    return `<td${span} style="${style.join(";")}">${content}</td>`;
  }

  private split(built: Built[], height: number) {
    const { heights } = this.options;
    const long = built.findIndex((item) => item.parts.length > 1);
    if (!heights || long < 0 || built.some((item, at) => item.cell.valign !== "top" || (at !== long && item.parts.length > 1))) return undefined;
    const { parts } = built[long];
    const others = built.filter((_, at) => at !== long);
    const mark = (at: number) => `<div id="m${at}"></div>`;
    const box = (item: Built, content: string) => `<table style="border-collapse:collapse;width:${pt(item.inner)}"><tr><td style="width:${pt(item.inner)};padding:0">${content}</td></tr></table>`;
    const body = [
      box(built[long], parts.map((part, at) => part + mark(at)).join("")),
      mark(parts.length),
      ...others.map((item, at) => box(item, item.parts.join("") || "\u00a0") + mark(parts.length + 1 + at)),
    ].join("");
    const ys = heights(documentHtml(body), parts.length + 1 + others.length);
    if (!ys) return undefined;
    const lead = built[long].cell.padding[0];
    const need = Math.max(0, ...others.map((item, at) => item.cell.padding[0] + ys[parts.length + 1 + at] - ys[parts.length + at])) - lead;
    const first = ys.slice(0, parts.length).findIndex((end) => end >= need - 0.01);
    if (first < 0 || first >= parts.length - 1) return undefined;
    const rest = height > 0 ? height - ys[parts.length - 2] : 0;
    const groups = [parts.slice(0, first + 1).join(""), ...parts.slice(first + 1)];
    return groups
      .map((content, at) => {
        const head = at === 0;
        const tail = at === groups.length - 1;
        const cells = built.map((item, column) => {
          const { top: over, bottom: under, ...sides } = item.cell.borders;
          const borders: Borders = { ...sides, ...(head && over ? { top: over } : {}), ...(tail && under ? { bottom: under } : {}) };
          const [top, right, bottom, start] = item.cell.padding;
          const text = column === long ? content : head ? item.parts.join("") || "\u00a0" : "";
          return this.cell(item.cell, item.inner, [head ? top : 0, right, tail ? bottom : 0, start], borders, text);
        });
        return `${tail && rest > 0 ? `<tr style="height:${pt(rest)}">` : "<tr>"}${cells.join("")}</tr>`;
      })
      .join("");
  }
}

export function blocksHtml(blocks: Block[], page: PageBox, options: HtmlOptions) {
  const width = page.width - page.left - page.right;
  const writer = new Writer(options, page);
  const body = writer.blocks(blocks, width, true);
  const html = documentHtml(`${body}<div id="end"></div>`, [page.top, page.right, page.bottom, page.left]);
  const anchors = [...writer.anchors];
  return { html, anchors, frames: writer.frames(width) };
}
