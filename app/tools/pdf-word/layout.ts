import type { Box, SourceDocument, SourceDot, SourceFill, SourceLine, SourceLink, SourcePage, SourcePicture, SourceRule, SourceSpan } from "~/lib/mupdf/word";
import type { Block, Cell, Line, ListFormat, ListItem, Margins, Paragraph, Picture, Row, Run, Tab, Table, WordDocument } from "./model";
import { swatch } from "./swatch";

export type OcrLine = { text: string; box: Box };

export type PageScan = { data: Uint8Array; type: "png" | "jpeg" };

type Item =
  | { kind: "line"; box: Box; line: SourceLine }
  | { kind: "table"; box: Box; grid: Grid }
  | { kind: "picture"; box: Box; picture: SourcePicture };

type Segment = { at: number; from: number; to: number; width: number; color: number; drawn: boolean };

type GridCell = { row: number; col: number; rows: number; cols: number; box: Box; items: Item[] };

type Grid = { xs: number[]; ys: number[]; cells: GridCell[]; box: Box };

type Context = {
  page: SourcePage;
  body: number;
  font: string;
  usedRules: Set<SourceRule>;
  usedFills: Set<SourceFill>;
  lists: ListState;
  horizontal: Segment[];
  vertical: Segment[];
  align?: "left" | "right";
  wrap?: number;
  bounds: Box;
};

type ListState = { next: number; open?: { id: number; format: ListFormat; level: number; number: number; x: number } };

const tolerance = 2;

const padding = 2;

const ascent = 0.905;

const descent = 0.212;

const single = 1.15;

const markerOnly = /^\s*([•●◦○▪■□▫◆◇►▸‣⁃∙·✓✔➢➤→\-–—*]|\(?(\d{1,3}|[a-z]|[ivxlc]{1,5}|[A-Z])[.)])\s*$/;

function area(box: Box) {
  return Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
}

function overlap(a: Box, b: Box) {
  return area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
}

function union(a: Box, b: Box): Box {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function inside(box: Box, frame: Box, share = 0.6) {
  return overlap(box, frame) >= area(box) * share;
}

function median(values: number[], fallback = 0) {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function hex(color: number) {
  return color.toString(16).padStart(6, "0").toUpperCase();
}

function luminance(color: number) {
  return (0.2126 * ((color >> 16) & 255) + 0.7152 * ((color >> 8) & 255) + 0.0722 * (color & 255)) / 255;
}

function textColor(color: number) {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  return Math.max(r, g, b) < 0x20 ? undefined : hex(color);
}

const knownFamilies: Record<string, string> = {
  times: "Times New Roman",
  timesroman: "Times New Roman",
  courier: "Courier New",
  helveticaneue: "Helvetica Neue",
  dejavusans: "DejaVu Sans",
  dejavuserif: "DejaVu Serif",
  dejavusansmono: "DejaVu Sans Mono",
  symbolmt: "Symbol",
  wingdingsregular: "Wingdings",
};

export function familyName(raw: string, mono: boolean, serif: boolean) {
  const name = raw.replace(/^[A-Z]{6}\+/, "");
  const [first = "", style = ""] = name.split(/[-,_]/);
  const base = first.replace(/(PSMT|PS|MT|Std|LT)$/, "");
  const known = knownFamilies[base.toLowerCase()];
  if (known) return known;
  if (base.length < 3 || /^(font|f\d|t3|type3|cid|[a-f0-9]{6,}$)/i.test(base) || /\d{4,}/.test(base)) {
    return mono ? "Courier New" : serif ? "Times New Roman" : "";
  }
  let family = base
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim();
  if (/^light$/i.test(style) && /^(Calibri|Segoe UI|Helvetica Neue)$/.test(family)) family += " Light";
  return family;
}

function spanFamily(span: SourceSpan) {
  return familyName(span.font, span.mono, span.serif);
}

function textOf(line: SourceLine) {
  return line.spans.map((span) => span.text).join("");
}

function sizeOf(line: SourceLine) {
  const counts = new Map<number, number>();
  for (const span of line.spans) counts.set(span.size, (counts.get(span.size) ?? 0) + span.text.trim().length);
  let best = line.spans[0]?.size ?? 10;
  let most = -1;
  for (const [size, count] of counts) if (count > most) [best, most] = [size, count];
  return best;
}

function baselineOf(line: SourceLine) {
  return median(line.spans.filter((span) => span.text.trim()).map((span) => span.baseline), line.box[3]);
}

function peakOf(spans: SourceSpan[]) {
  return Math.max(0, ...spans.filter((span) => span.text.trim()).map((span) => span.size)) || spans[0]?.size || 10;
}

function itemTop(item: Item) {
  return item.kind === "line" ? baselineOf(item.line) - peakOf(item.line.spans) * ascent : item.box[1];
}

function itemBottom(item: Item) {
  return item.kind === "line" ? baselineOf(item.line) + peakOf(item.line.spans) * (single - ascent) : item.box[3];
}

const symbolFamily = /symbol|dingbat|wingding|webding|emoji|awesome|icons/i;

function documentStyle(pages: SourcePage[]) {
  const sizes = new Map<number, number>();
  const fonts = new Map<string, number>();
  let drawnWidth = 0;
  let drawnChars = 0;
  for (const page of pages) {
    for (const line of page.lines) {
      for (const span of line.spans) {
        const count = span.text.trim().length;
        const size = Math.round(span.size * 2) / 2;
        sizes.set(size, (sizes.get(size) ?? 0) + count);
        if (span.mono) continue;
        if (!span.font) {
          drawnWidth += (span.box[2] - span.box[0]) / span.size;
          drawnChars += span.text.length;
          continue;
        }
        const family = spanFamily(span);
        if (family && !symbolFamily.test(family)) fonts.set(family, (fonts.get(family) ?? 0) + count);
      }
    }
  }
  if (drawnChars > 0) {
    const family = drawnWidth / drawnChars >= 0.43 ? "Arial" : "Calibri";
    fonts.set(family, (fonts.get(family) ?? 0) + drawnChars);
  }
  const top = <T,>(map: Map<T, number>, fallback: T) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
  return { size: Math.min(16, Math.max(7, top(sizes, 11))), font: top(fonts, "Calibri") };
}

const bulletLike = /^[•●◦○▪■·∙°º*oOQ0eé]$/;

const bulletSymbol = /^[•●◦○▪■·∙°º*]$/;

const capHeight = 0.727;

const xHeight = 0.546;

type Reading = { text: string; box: Box; baseline?: number; low?: number; high?: number };

function glyphsIn(glyphs: Box[], box: Box) {
  return glyphs.filter((glyph) => {
    const x = (glyph[0] + glyph[2]) / 2;
    const y = (glyph[1] + glyph[3]) / 2;
    return x >= box[0] - 1 && x <= box[2] + 1 && y >= box[1] - 1 && y <= box[3] + 1;
  });
}

function measure(read: OcrLine, glyphs: Box[]): Reading {
  const text = read.text.replace(/\s+/g, " ").trim();
  const found = glyphsIn(glyphs, read.box);
  if (found.length < 3) return { text, box: read.box };
  let mode = found[0][3];
  let most = 0;
  for (const glyph of found) {
    const count = found.filter((other) => Math.abs(other[3] - glyph[3]) <= 0.6).length;
    if (count > most || (count === most && glyph[3] < mode)) [mode, most] = [glyph[3], count];
  }
  const sitting = found.filter((glyph) => Math.abs(glyph[3] - mode) <= 0.75);
  const baseline = median(sitting.map((glyph) => glyph[3]));
  const heights = sitting.map((glyph) => baseline - glyph[1]).sort((a, b) => a - b);
  return { text, box: read.box, baseline, low: heights[heights.length >> 1], high: heights[Math.min(heights.length - 1, Math.floor(heights.length * 0.9))] };
}

function mixed(read: Reading) {
  return read.low !== undefined && read.high !== undefined && read.high > read.low * 1.18;
}

function readingSize(read: Reading, body: number) {
  if (read.low === undefined || read.high === undefined) return (read.box[3] - read.box[1]) * 0.96;
  if (mixed(read)) return (read.high / capHeight + read.low / xHeight) / 2;
  const candidates = [read.low / capHeight, read.low / xHeight];
  return candidates.sort((a, b) => Math.abs(Math.log(a / body)) - Math.abs(Math.log(b / body)))[0];
}

function bodyOf(reads: Reading[]) {
  const weighted = reads.filter(mixed).flatMap((read) => Array.from({ length: Math.max(1, read.text.length) }, () => readingSize(read, 0)));
  if (weighted.length > 0) return median(weighted);
  return median(reads.map((read) => (read.box[3] - read.box[1]) * 0.96), 11);
}

function locate(text: string, needle: string): [number, number] | null {
  const target = needle.replace(/\s+/g, "").toLowerCase();
  if (!target) return null;
  const positions: number[] = [];
  let compact = "";
  for (let index = 0; index < text.length; index += 1) {
    if (/\s/.test(text[index])) continue;
    positions.push(index);
    compact += text[index].toLowerCase();
  }
  const at = compact.indexOf(target);
  return at < 0 ? null : [positions[at], positions[at + target.length - 1] + 1];
}

function estimate(span: SourceSpan, host: SourceSpan): [number, number] {
  const width = Math.max(1, host.box[2] - host.box[0]);
  const length = host.text.length;
  let start = Math.max(0, Math.min(length, Math.round(((span.box[0] - host.box[0]) / width) * length)));
  if ([...span.text.trim()].length === 1) {
    while (start < length - 1 && /\s/.test(host.text[start])) start += 1;
    return [start, Math.min(length, start + 1)];
  }
  let end = Math.max(start, Math.min(length, Math.round(((span.box[2] - host.box[0]) / width) * length)));
  while (start > 0 && !/\s/.test(host.text[start - 1])) start -= 1;
  while (end < length && !/\s/.test(host.text[end])) end += 1;
  return [start, end];
}

function placeSpan(spans: SourceSpan[], span: SourceSpan) {
  const needle = span.text.trim();
  if (!needle) return spans;
  const center = (span.box[0] + span.box[2]) / 2;
  const index = spans.findIndex((item) => !item.font && center >= item.box[0] - 2 && center <= item.box[2] + 2);
  if (index < 0) return spans;
  const host = spans[index];
  const [start, end] = locate(host.text, needle) ?? estimate(span, host);
  const before = host.text.slice(0, start);
  const after = host.text.slice(end);
  const pieces: SourceSpan[] = [];
  if (before.trim()) pieces.push({ ...host, text: before, box: [host.box[0], host.box[1], Math.max(host.box[0], span.box[0]), host.box[3]] });
  pieces.push({ ...span, text: needle });
  if (after.trim()) pieces.push({ ...host, text: after, box: [Math.min(host.box[2], span.box[2]), host.box[1], host.box[2], host.box[3]] });
  return [...spans.slice(0, index), ...pieces, ...spans.slice(index + 1)];
}

function spanBaseline(line: SourceLine) {
  return median(line.spans.map((span) => span.baseline));
}

function spanSize(line: SourceLine) {
  return Math.max(...line.spans.map((span) => span.size));
}

function joinPieces(lines: SourceLine[]) {
  const result: SourceLine[] = [];
  for (const line of [...lines].sort((a, b) => a.box[0] - b.box[0])) {
    const baseline = spanBaseline(line);
    const size = spanSize(line);
    const host = result.find((other) => {
      const gap = line.box[0] - other.box[2];
      return Math.abs(spanBaseline(other) - baseline) <= Math.min(size, spanSize(other)) * 0.3 && gap > -1 && gap < Math.max(size, spanSize(other)) * 1.6;
    });
    if (!host) {
      result.push({ box: line.box, spans: [...line.spans] });
      continue;
    }
    const last = host.spans.at(-1)!;
    const [head, ...rest] = line.spans;
    const lead = head.text.replace(/^\s+(?=[,.;:!?)\]}%])/, "");
    const spaced = line.box[0] - host.box[2] > Math.min(size, spanSize(host)) * 0.15 && !/\s$/.test(last.text) && !/^[\s,.;:!?)\]}%]/.test(lead);
    host.spans.push({ ...head, text: spaced ? ` ${lead}` : lead }, ...rest);
    host.box = union(host.box, line.box);
  }
  for (const line of result) {
    const drawn = line.spans.filter((span) => !span.font && span.text.trim());
    if (drawn.length < 2) continue;
    const counts = new Map<number, number>();
    for (const span of drawn) counts.set(span.size, (counts.get(span.size) ?? 0) + span.text.trim().length);
    const main = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    line.spans = line.spans.map((span) => (!span.font && (Math.abs(span.size - main) <= main * 0.3 || span.text.trim().length <= 3) ? { ...span, size: main } : span));
  }
  return result;
}

function withoutBullet(read: Reading, page: SourcePage): Reading {
  const covered = (box: Box) => {
    const x = (box[0] + box[2]) / 2;
    const y = (box[1] + box[3]) / 2;
    return x >= read.box[0] - 1 && x <= read.box[2] + 1 && y >= read.box[1] - 1 && y <= read.box[3] + 1;
  };
  if (bulletLike.test(read.text.trim()) && page.dots.some((item) => covered(item.box))) return { ...read, text: "" };
  const height = read.box[3] - read.box[1];
  const baseline = read.baseline ?? read.box[3] - height * 0.15;
  const dot = page.dots.find((item) => {
    const x = (item.box[0] + item.box[2]) / 2;
    const y = (item.box[1] + item.box[3]) / 2;
    return x >= read.box[0] - 1 && x <= read.box[0] + height * 1.2 && y >= read.box[1] && y <= read.box[3] && item.box[3] <= baseline - height * 0.05 && item.box[3] - item.box[1] <= height * 0.6;
  });
  if (!dot) return read;
  const after = page.glyphs
    .filter((glyph) => glyph[0] >= dot.box[2] + 0.2 && glyph[0] <= read.box[2] && (glyph[1] + glyph[3]) / 2 >= read.box[1] && (glyph[1] + glyph[3]) / 2 <= read.box[3])
    .sort((a, b) => a[0] - b[0]);
  let count = 0;
  let right = after[0]?.[0] ?? 0;
  for (const glyph of after) {
    if (glyph[0] - right > height * 0.2) break;
    count += 1;
    right = Math.max(right, glyph[2]);
  }
  const token = [...(/^\s*(\S+)/.exec(read.text)?.[1] ?? "")];
  let text = read.text;
  if (token.length === 1 && bulletLike.test(token[0])) text = text.replace(/^\s*\S\s*/, "");
  else if (token.length > 1 && (bulletSymbol.test(token[0]) || (bulletLike.test(token[0]) && (/[\p{Lu}1-9]/u.test(token[1]) || count === token.length - 1)))) {
    text = text.replace(/^\s*\S/, "");
  }
  return { ...read, text, box: [Math.max(read.box[0], dot.box[2] + 0.3), read.box[1], read.box[2], read.box[3]] };
}

function tight(span: SourceSpan, glyphs: Box[]): SourceSpan {
  if (span.font) return span;
  const found = glyphsIn(glyphs, span.box);
  if (found.length === 0) return span;
  const left = Math.max(span.box[0], Math.min(...found.map((glyph) => glyph[0])));
  const right = Math.min(span.box[2], Math.max(...found.map((glyph) => glyph[2])));
  return right > left ? { ...span, box: [left, span.box[1], right, span.box[3]] } : span;
}

function spaced(spans: SourceSpan[]) {
  const result = [...spans];
  for (let index = 1; index < result.length; index += 1) {
    const previous = result[index - 1];
    const next = result[index];
    if (previous.font && next.font) continue;
    if (next.box[0] - previous.box[2] <= Math.min(previous.size, next.size) * 0.2) continue;
    if (/[\s([{¿¡"'“‘/]$/.test(previous.text) || /^[\s,.;:!?)\]}%"'”’]/.test(next.text)) continue;
    if (next.font) result[index - 1] = { ...previous, text: `${previous.text} ` };
    else result[index] = { ...next, text: ` ${next.text}` };
  }
  return result;
}

const fewestOcrChars = 40;

export function readsAsText(lines: readonly { text: string }[]) {
  return lines.reduce((sum, line) => sum + line.text.replace(/\s/g, "").length, 0) >= fewestOcrChars;
}

export function mergeOcr(page: SourcePage, ocr: OcrLine[]): SourceLine[] {
  const reads = ocr
    .map((read) => withoutBullet(measure(read, page.glyphs), page))
    .filter((read) => read.text.trim() && !page.pictures.some((picture) => picture.figure && overlap(picture.box, read.box) > area(read.box) * 0.6));
  const body = bodyOf(reads);
  const used = new Set<SourceLine>();
  const lines: SourceLine[] = [];
  for (const read of reads) {
    let size = readingSize(read, body);
    if (Math.abs(size - body) <= body * 0.1 || (read.low === undefined && read.text.trim().length <= 3 && size < body)) size = body;
    size = Math.max(6, Math.min(48, Math.round(size * 2) / 2));
    const height = read.box[3] - read.box[1];
    const baseline = read.baseline ?? read.box[3] - height * 0.15;
    const box: Box = [read.box[0], baseline - size * ascent, read.box[2], baseline + size * descent];
    let spans: SourceSpan[] = [{ text: read.text, box, baseline, size, font: "", bold: false, italic: false, mono: false, serif: false, color: 0 }];
    const real = page.lines.filter((line) => !used.has(line) && inside(line.box, read.box, 0.5));
    for (const line of real) {
      used.add(line);
      for (const span of [...line.spans].sort((a, b) => a.box[0] - b.box[0])) spans = placeSpan(spans, span);
    }
    spans = spaced(spans.map((span) => tight(span, page.glyphs)));
    lines.push({ box: spans.map((span) => span.box).reduce(union), spans });
  }
  const rest = page.lines.filter((line) => !used.has(line) && !reads.some((read) => overlap(line.box, read.box) > area(line.box) * 0.3));
  return joinPieces([...lines, ...rest]);
}

function dotLine(dot: SourceDot): SourceLine {
  const size = Math.min(14, Math.max(5, (dot.box[3] - dot.box[1]) / 0.6));
  const baseline = (dot.box[1] + dot.box[3]) / 2 + size * 0.3;
  const box: Box = [dot.box[0], baseline - size * ascent, dot.box[2], baseline + size * descent];
  return { box, spans: [{ text: dot.hollow ? "○" : "●", box, baseline, size, font: "", bold: false, italic: false, mono: false, serif: false, color: dot.color }] };
}

function bulleted(page: SourcePage, lines: SourceLine[]) {
  if (page.dots.length === 0) return lines;
  const result = [...lines];
  const marked = new Set<SourceLine>();
  const loose: SourceDot[] = [];
  for (const dot of [...page.dots].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])) {
    const height = dot.box[3] - dot.box[1];
    const middle = (dot.box[1] + dot.box[3]) / 2;
    let best: { index: number; distance: number } | undefined;
    for (const [index, line] of result.entries()) {
      if (marked.has(line)) continue;
      const size = sizeOf(line);
      const baseline = baselineOf(line);
      if (height < size * 0.15 || height > size * 0.55) continue;
      if (middle < baseline - size * 0.62 || middle > baseline - size * 0.12 || dot.box[3] > baseline - size * 0.05) continue;
      const distance = line.box[0] - dot.box[2];
      if (distance > size * 2.6 || distance < -0.5) continue;
      if (!best || Math.abs(distance) < Math.abs(best.distance)) best = { index, distance };
    }
    if (!best) {
      loose.push(dot);
      continue;
    }
    const line = result[best.index];
    const size = sizeOf(line);
    const baseline = baselineOf(line);
    const crowded = result.some((other) => other !== line && Math.abs(baselineOf(other) - baseline) < size * 0.35 && other.box[0] < dot.box[0] - 0.5 && other.box[2] > dot.box[0] - size * 1.5);
    if (crowded) {
      loose.push(dot);
      continue;
    }
    const box: Box = [dot.box[0], baseline - size * ascent, dot.box[2], baseline + size * descent];
    const marker: SourceLine = { box, spans: [{ text: dot.hollow ? "◦" : "•", box, baseline, size, font: "", bold: false, italic: false, mono: false, serif: false, color: dot.color }] };
    result.push(marker);
    marked.add(marker);
    marked.add(line);
  }
  const free = (dot: SourceDot) => !page.pictures.some((picture) => overlap(picture.box, dot.box) > 0) && !result.some((line) => overlap(line.box, dot.box) > area(dot.box) * 0.5);
  return [...result, ...loose.filter(free).map(dotLine)];
}

function withoutStrokes(page: SourcePage, ocr: OcrLine[]): SourcePage {
  const boxes = ocr.map((read): Box => [read.box[0] - 1, read.box[1] - 1, read.box[2] + 1, read.box[3] + 1]);
  const covered = (box: Box) => boxes.some((read) => overlap(read, box) >= area(box) * 0.5);
  const strokes = [...page.rules.filter((rule) => covered(rule.box)), ...page.fills.filter((fill) => luminance(fill.color) < 0.5 && covered(fill.box))];
  return {
    ...page,
    rules: page.rules.filter((rule) => !strokes.includes(rule)),
    fills: page.fills.filter((fill) => !strokes.includes(fill)),
    glyphs: [...page.glyphs, ...strokes.map((stroke) => stroke.box)],
  };
}

function highlight(fill: SourceFill, lines: SourceLine[]) {
  const spans = lines.flatMap((line) => line.spans).filter((span) => span.text.trim() && overlap(span.box, fill.box) >= area(span.box) * 0.6);
  if (spans.length === 0) return false;
  const size = Math.max(...spans.map((span) => span.size));
  if (fill.box[3] - fill.box[1] > size * 2.2) return false;
  const left = Math.min(...spans.map((span) => span.box[0]));
  const right = Math.max(...spans.map((span) => span.box[2]));
  return left - fill.box[0] <= size * 1.2 && fill.box[2] - right <= size * 1.2;
}

function segmentsOf(page: SourcePage, lines: SourceLine[]) {
  const horizontal: Segment[] = [];
  const vertical: Segment[] = [];
  for (const rule of page.rules) {
    const [x0, y0, x1, y1] = rule.box;
    if (x1 - x0 >= y1 - y0) horizontal.push({ at: (y0 + y1) / 2, from: x0, to: x1, width: Math.max(0.25, y1 - y0), color: rule.color, drawn: true });
    else vertical.push({ at: (x0 + x1) / 2, from: y0, to: y1, width: Math.max(0.25, x1 - x0), color: rule.color, drawn: true });
  }
  for (const fill of page.fills) {
    const [x0, y0, x1, y1] = fill.box;
    if (area(fill.box) > page.width * page.height * 0.8 || highlight(fill, lines)) continue;
    horizontal.push({ at: y0, from: x0, to: x1, width: 0, color: fill.color, drawn: false });
    horizontal.push({ at: y1, from: x0, to: x1, width: 0, color: fill.color, drawn: false });
    vertical.push({ at: x0, from: y0, to: y1, width: 0, color: fill.color, drawn: false });
    vertical.push({ at: x1, from: y0, to: y1, width: 0, color: fill.color, drawn: false });
  }
  return { horizontal, vertical };
}

function mergeSegments(segments: Segment[]) {
  const sorted = [...segments].sort((a, b) => a.at - b.at || a.from - b.from);
  const merged: Segment[] = [];
  for (const segment of sorted) {
    const last = merged.findLast((item) => Math.abs(item.at - segment.at) <= 1 && segment.from <= item.to + 1 && segment.to >= item.from - 1);
    if (last) {
      last.from = Math.min(last.from, segment.from);
      last.to = Math.max(last.to, segment.to);
      if (segment.drawn && (!last.drawn || segment.width > last.width)) {
        last.width = segment.width;
        last.color = segment.color;
      }
      last.drawn ||= segment.drawn;
    } else merged.push({ ...segment });
  }
  return merged;
}

function clusterValues(values: number[], gap: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const value of sorted) {
    const last = groups.at(-1);
    if (last && value - last.at(-1)! <= gap) last.push(value);
    else groups.push([value]);
  }
  return groups.map((group) => median(group));
}

function coverage(segments: Segment[], at: number, from: number, to: number) {
  let covered = 0;
  for (const segment of segments) {
    if (Math.abs(segment.at - at) > tolerance) continue;
    covered += Math.max(0, Math.min(to, segment.to) - Math.max(from, segment.from));
  }
  return covered / Math.max(1, to - from);
}

function drawnLine(segments: Segment[], at: number, from: number, to: number): Line | undefined {
  const parts = segments.filter((segment) => segment.drawn && Math.abs(segment.at - at) <= tolerance && Math.min(to, segment.to) - Math.max(from, segment.from) > 0);
  const covered = parts.reduce((sum, segment) => sum + Math.max(0, Math.min(to, segment.to) - Math.max(from, segment.from)), 0);
  if (covered < (to - from) * 0.5 || parts.length === 0) return undefined;
  const thickest = parts.reduce((a, b) => (b.width > a.width ? b : a));
  return { color: hex(thickest.color), width: Math.min(6, thickest.width) };
}

function findGrids(rawH: Segment[], rawV: Segment[]) {
  const horizontal = mergeSegments(rawH);
  const vertical = mergeSegments(rawV);
  const parent = new Map<Segment, Segment>();
  const find = (segment: Segment): Segment => {
    const up = parent.get(segment) ?? segment;
    if (up === segment) return segment;
    const root = find(up);
    parent.set(segment, root);
    return root;
  };
  for (const h of horizontal) {
    for (const v of vertical) {
      if (v.at >= h.from - tolerance && v.at <= h.to + tolerance && h.at >= v.from - tolerance && h.at <= v.to + tolerance) {
        const a = find(h);
        const b = find(v);
        if (a !== b) parent.set(a, b);
      }
    }
  }
  const groups = new Map<Segment, { h: Segment[]; v: Segment[] }>();
  for (const h of horizontal) {
    const root = find(h);
    if (!groups.has(root)) groups.set(root, { h: [], v: [] });
    groups.get(root)!.h.push(h);
  }
  for (const v of vertical) {
    const root = find(v);
    if (!groups.has(root)) groups.set(root, { h: [], v: [] });
    groups.get(root)!.v.push(v);
  }
  const grids: Grid[] = [];
  for (const { h, v } of groups.values()) {
    if (h.length < 2 || v.length < 2) continue;
    const left = Math.min(...h.map((s) => s.from));
    const right = Math.max(...h.map((s) => s.to));
    const top = Math.min(...v.map((s) => s.from));
    const bottom = Math.max(...v.map((s) => s.to));
    const xs = clusterValues([...v.map((s) => s.at), left, right], 3).filter((x, index, all) => index === 0 || x - all[index - 1] > 3);
    const ys = clusterValues([...h.map((s) => s.at), top, bottom], 3).filter((y, index, all) => index === 0 || y - all[index - 1] > 3);
    if (xs.length < 2 || ys.length < 2) continue;
    if (!h.some((s) => s.drawn) && !v.some((s) => s.drawn) && (xs.length < 3 || ys.length < 3)) continue;
    const rows = ys.length - 1;
    const cols = xs.length - 1;
    const owner = Array.from({ length: rows * cols }, (_, index) => index);
    const root = (index: number): number => (owner[index] === index ? index : (owner[index] = root(owner[index])));
    const join = (a: number, b: number) => {
      const ra = root(a);
      const rb = root(b);
      if (ra !== rb) owner[Math.max(ra, rb)] = Math.min(ra, rb);
    };
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (c + 1 < cols && coverage(v, xs[c + 1], ys[r], ys[r + 1]) < 0.5) join(r * cols + c, r * cols + c + 1);
        if (r + 1 < rows && coverage(h, ys[r + 1], xs[c], xs[c + 1]) < 0.5) join(r * cols + c, (r + 1) * cols + c);
      }
    }
    const members = new Map<number, number[]>();
    for (let index = 0; index < rows * cols; index += 1) {
      const key = root(index);
      if (!members.has(key)) members.set(key, []);
      members.get(key)!.push(index);
    }
    const cells: GridCell[] = [];
    let valid = true;
    for (const indexes of members.values()) {
      const rs = indexes.map((index) => Math.floor(index / cols));
      const cs = indexes.map((index) => index % cols);
      const r0 = Math.min(...rs);
      const r1 = Math.max(...rs);
      const c0 = Math.min(...cs);
      const c1 = Math.max(...cs);
      if ((r1 - r0 + 1) * (c1 - c0 + 1) !== indexes.length) {
        valid = false;
        break;
      }
      cells.push({ row: r0, col: c0, rows: r1 - r0 + 1, cols: c1 - c0 + 1, box: [xs[c0], ys[r0], xs[c1 + 1], ys[r1 + 1]], items: [] });
    }
    if (!valid || cells.length < 2) {
      if (cells.length === 1 && (h.some((s) => s.drawn) || v.some((s) => s.drawn)) && valid) {
        grids.push({ xs, ys, cells, box: [xs[0], ys[0], xs.at(-1)!, ys.at(-1)!] });
      }
      continue;
    }
    grids.push({ xs, ys, cells, box: [xs[0], ys[0], xs.at(-1)!, ys.at(-1)!] });
  }
  return { grids, horizontal, vertical };
}

function pageItems(page: SourcePage, lines: SourceLine[]) {
  const { horizontal: rawH, vertical: rawV } = segmentsOf(page, lines);
  const drawn = findGrids(rawH.filter((s) => s.drawn), rawV.filter((s) => s.drawn));
  const soft = findGrids(rawH, rawV);
  const grids = [...drawn.grids, ...soft.grids.filter((grid) => !drawn.grids.some((other) => overlap(other.box, grid.box) > 0))];
  const horizontal = soft.horizontal;
  const vertical = soft.vertical;
  const free: Item[] = [
    ...lines.map((line): Item => ({ kind: "line", box: line.box, line })),
    ...page.pictures.map((picture): Item => ({ kind: "picture", box: picture.box, picture })),
  ];
  const items: Item[] = [];
  const sorted = [...grids].sort((a, b) => area(a.box) - area(b.box));
  const taken = new Set<Item>();
  const kept: Grid[] = [];
  for (const grid of sorted) {
    if (kept.some((other) => overlap(other.box, grid.box) > area(grid.box) * 0.5)) continue;
    let filled = 0;
    for (const item of free) {
      if (taken.has(item)) continue;
      const cx = (item.box[0] + item.box[2]) / 2;
      const cy = (item.box[1] + item.box[3]) / 2;
      const cell = grid.cells.find((c) => cx >= c.box[0] - 1 && cx <= c.box[2] + 1 && cy >= c.box[1] - 1 && cy <= c.box[3] + 1);
      if (!cell) continue;
      cell.items.push(item);
      taken.add(item);
      filled += 1;
    }
    if (filled === 0) {
      for (const cell of grid.cells) cell.items = [];
      continue;
    }
    kept.push(grid);
  }
  for (const grid of kept) items.push({ kind: "table", box: grid.box, grid });
  for (const item of free) if (!taken.has(item)) items.push(item);
  const onGrid = (rule: SourceRule, grid: Grid) => {
    const [x0, y0, x1, y1] = rule.box;
    if (!inside(rule.box, [grid.box[0] - 2, grid.box[1] - 2, grid.box[2] + 2, grid.box[3] + 2], 0.8)) return false;
    const across = x1 - x0 >= y1 - y0;
    const at = across ? (y0 + y1) / 2 : (x0 + x1) / 2;
    return (across ? grid.ys : grid.xs).some((value) => Math.abs(value - at) <= tolerance + 1);
  };
  const gridRules = new Set(page.rules.filter((rule) => kept.some((grid) => onGrid(rule, grid))));
  return { items, horizontal, vertical, gridRules };
}

function bandGaps(items: Item[], threshold: number) {
  const sorted = [...items].sort((a, b) => a.box[1] - b.box[1]);
  const bands: Item[][] = [];
  let bottom = -Infinity;
  for (const item of sorted) {
    if (bands.length === 0 || item.box[1] - bottom > threshold) bands.push([item]);
    else bands.at(-1)!.push(item);
    bottom = Math.max(bottom, item.box[3]);
  }
  return bands;
}

function supported(items: Item[], left: number, right: number) {
  const lines = items.flatMap((item) => (item.kind === "line" && !markerOnly.test(textOf(item.line)) ? [item] : []));
  const rows = (list: Item[]) => new Set(list.map((item) => Math.round((item.box[1] + item.box[3]) / 4))).size;
  const before = lines.filter((item) => item.box[2] <= left + 0.5 && item.box[2] >= left - 1.5);
  const after = lines.filter((item) => item.box[0] >= right - 0.5 && item.box[0] <= right + 1.5);
  const leftSide = lines.filter((item) => item.box[2] <= left + 0.5);
  return Math.max(rows(before), rows(after)) >= 3 && rows(leftSide) >= 3;
}

function markersOnly(items: Item[], from: number, to: number) {
  const column = items.filter((item) => item.box[0] >= from - 0.5 && item.box[2] <= to + 0.5);
  return column.length > 0 && column.every((item) => item.kind === "line" && markerOnly.test(textOf(item.line)));
}

function gutters(items: Item[], minimum: number, narrow = minimum) {
  const sorted = [...items].sort((a, b) => a.box[0] - b.box[0]);
  const result: [number, number][] = [];
  let right = -Infinity;
  let start = -Infinity;
  for (const item of sorted) {
    const gap = item.box[0] - right;
    if (right > -Infinity && (gap >= minimum || (gap >= narrow && supported(items, right, item.box[0]))) && !markersOnly(items, start, right)) {
      result.push([right, item.box[0]]);
      start = item.box[0];
    }
    right = Math.max(right, item.box[2]);
  }
  return result;
}

function visualRows(items: Item[]) {
  const sorted = [...items].sort((a, b) => a.box[1] - b.box[1]);
  const rows: Item[][] = [];
  let bottom = -Infinity;
  for (const item of sorted) {
    const middle = (item.box[1] + item.box[3]) / 2;
    if (rows.length === 0 || middle > bottom) rows.push([item]);
    else rows.at(-1)!.push(item);
    bottom = Math.max(...rows.at(-1)!.map((other) => other.box[3]));
  }
  return rows;
}

function splitHeadings(band: Item[]) {
  const rows = visualRows(band);
  const result: Item[][] = [];
  while (rows.length > 1 && rows[0].length === 1 && rows[0][0].kind === "line") {
    const head = rows[0][0].line;
    const rest = rows.slice(1).flat().flatMap((item) => (item.kind === "line" ? item.line.spans : []));
    const restSize = median(rest.filter((span) => span.text.trim()).map((span) => span.size), 0);
    const restBold = rest.some((span) => span.bold && span.text.trim());
    const bigger = sizeOf(head) >= restSize * 1.12;
    const bolder = head.spans.every((span) => span.bold || !span.text.trim()) && !restBold;
    if (!bigger && !bolder) break;
    result.push(rows.shift()!);
  }
  result.push(rows.flat());
  return result;
}

function columnAlign(column: Item[]): "left" | "right" {
  const lines = column.filter((item) => item.kind === "line");
  if (lines.length < 2) return "left";
  const lefts = lines.map((item) => item.box[0]);
  const rights = lines.map((item) => item.box[2]);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  return spread(rights) <= 1.5 && spread(lefts) > 1.5 ? "right" : "left";
}

function lineCount(items: Item[]) {
  return items.filter((item) => item.kind === "line").length;
}

function arrange(items: Item[], frame: Box, context: Context, depth = 0): Block[] {
  if (items.length === 0) return [];
  const blocks: Block[] = [];
  const threshold = context.body * 0.9;
  const minimumGutter = Math.max(9, context.body * 1.1);
  const narrowGutter = Math.max(6.5, padding * 2 + 2);
  const bands = bandGaps(items, threshold).flatMap((band) => (band.length > 1 ? splitHeadings(band) : [band]));
  const merged: Item[][] = [];
  for (const band of bands) {
    const last = merged.at(-1);
    if (last) {
      const a = gutters(last, minimumGutter).length;
      const b = gutters(band, minimumGutter).length;
      const shared = a > 0 && b > 0 && gutters([...last, ...band], minimumGutter).length >= Math.max(a, b);
      if (shared && lineCount(band) > 0) {
        last.push(...band);
        continue;
      }
    }
    merged.push([...band]);
  }
  let flow: Item[] = [];
  let previousBottom: number | null = null;
  const flush = () => {
    if (flow.length === 0) return;
    const result = flowBlocks(flow, frame, context, previousBottom);
    blocks.push(...result.blocks);
    previousBottom = result.bottom;
    flow = [];
  };
  for (const band of merged) {
    const found = depth < 4 && gutters(band, minimumGutter).length > 0 ? gutters(band, minimumGutter, narrowGutter) : [];
    if (found.length === 0) {
      flow.push(...band);
      continue;
    }
    flush();
    const columns: Item[][] = [];
    const edges = [frame[0] - 1e6, ...found.map(([a, b]) => (a + b) / 2), frame[2] + 1e6];
    for (let index = 0; index + 1 < edges.length; index += 1) {
      columns.push(band.filter((item) => (item.box[0] + item.box[2]) / 2 >= edges[index] && (item.box[0] + item.box[2]) / 2 < edges[index + 1]));
    }
    const nonEmpty = columns.filter((column) => column.length > 0);
    const flowing =
      nonEmpty.length <= 3 &&
      nonEmpty.every((column) => {
        const box = column.map((item) => item.box).reduce(union);
        const lines = column.filter((item) => item.kind === "line");
        const wide = box[2] - box[0] >= (frame[2] - frame[0]) * 0.28;
        const long = median(lines.map((item) => item.box[2] - item.box[0])) >= (box[2] - box[0]) * 0.75;
        return lines.length >= 8 && wide && long;
      });
    if (flowing) {
      for (const column of nonEmpty) {
        const box = column.map((item) => item.box).reduce(union);
        blocks.push(...arrange(column, [box[0], box[1], box[2], box[3]], context, depth + 1));
      }
      previousBottom = Math.max(...band.map(itemBottom));
      continue;
    }
    const { table, top, bottom } = layoutTable(columns, edges, frame, context, depth);
    table.before = previousBottom === null ? Math.max(0, top - frame[1]) : Math.max(0, top - previousBottom);
    blocks.push(table);
    previousBottom = bottom;
  }
  flush();
  return blocks;
}

function rowBreaks(items: Item[], rules: SourceRule[], box: Box, context: Context) {
  const sorted = [...items].sort((a, b) => a.box[1] - b.box[1]);
  const gaps: { at: number; size: number }[] = [];
  let bottom = sorted[0]?.box[3] ?? 0;
  for (const item of sorted.slice(1)) {
    if (item.box[1] > bottom) gaps.push({ at: (item.box[1] + bottom) / 2, size: item.box[1] - bottom });
    bottom = Math.max(bottom, item.box[3]);
  }
  const usual = median(gaps.map((gap) => gap.size), 0);
  const smallest = Math.min(...gaps.map((gap) => gap.size), Infinity);
  const limit = usual > smallest * 1.4 ? (usual + smallest) / 2 : smallest * 1.3 + 0.5;
  const breaks = gaps.filter((gap) => gap.size >= limit || gap.size > context.body * 0.8).map((gap) => gap.at);
  for (const rule of rules) {
    const y = (rule.box[1] + rule.box[3]) / 2;
    if (y > box[1] + 2 && y < box[3] - 2 && !breaks.some((at) => Math.abs(at - y) < 3)) {
      const crossing = items.some((item) => item.box[1] < y - 1 && item.box[3] > y + 1);
      if (!crossing) breaks.push(y);
    }
  }
  return breaks.sort((a, b) => a - b);
}

function splitBaselines(group: Item[], columns: Item[][], extents: Box[]) {
  const marks = group
    .flatMap((item) => (item.kind === "line" ? [{ item, base: baselineOf(item.line), size: sizeOf(item.line), column: columns.findIndex((column) => column.includes(item)) }] : []))
    .sort((a, b) => a.base - b.base);
  const clusters: (typeof marks)[] = [];
  for (const mark of marks) {
    const last = clusters.at(-1);
    if (last && Math.abs(mark.base - last[0].base) <= Math.min(mark.size, last[0].size) * 0.3) last.push(mark);
    else clusters.push([mark]);
  }
  const shared = clusters.filter((cluster) => new Set(cluster.map((mark) => mark.column)).size >= 2);
  if (shared.length < 2) return [group];
  const independent = columns.some((_, at) => {
    const own = shared.flatMap((cluster) => cluster.filter((mark) => mark.column === at));
    if (own.length < 2) return false;
    const lefts = own.map((mark) => mark.item.box[0]);
    const width = extents[at][2] - extents[at][0];
    return Math.max(...lefts) - Math.min(...lefts) > 1.5 || own.slice(0, -1).some((mark) => mark.item.box[2] - mark.item.box[0] < width * 0.75);
  });
  if (!independent) return [group];
  const cuts = shared.slice(1).map((cluster) => Math.min(...cluster.map((mark) => mark.item.box[1])) - 0.5);
  const parts: Item[][] = cuts.map(() => []);
  parts.push([]);
  for (const item of group) {
    const middle = (item.box[1] + item.box[3]) / 2;
    const index = cuts.filter((cut) => middle >= cut).length;
    parts[index].push(item);
  }
  return parts.filter((part) => part.length > 0);
}

function layoutTable(columns: Item[][], edges: number[], frame: Box, context: Context, depth: number) {
  const all = columns.flat();
  const box = all.map((item) => item.box).reduce(union);
  const aligns = columns.map(columnAlign);
  const extents = columns.map((column) => column.map((item) => item.box).reduce(union));
  const xs = [box[0] - padding];
  for (let index = 1; index < columns.length; index += 1) {
    const end = extents[index - 1][2] + padding;
    const start = extents[index][0] - padding;
    const boundary = aligns[index - 1] === "right" ? end : aligns[index - 1] === "left" && aligns[index] === "right" ? Math.max(end, Math.min(start, (end + start) / 2)) : start;
    xs.push(Math.max(xs.at(-1)! + padding * 2 + 2, Math.min(box[2] - 2, Number.isFinite(boundary) ? boundary : edges[index])));
  }
  xs.push(Math.max(xs.at(-1)! + padding * 2 + 2, box[2] + padding + (aligns.at(-1) === "right" ? 0 : 1)));
  const rules = context.page.rules.filter((rule) => {
    const [x0, y0, x1, y1] = rule.box;
    return !context.usedRules.has(rule) && y1 - y0 < x1 - x0 && x1 - x0 >= (box[2] - box[0]) * 0.6 && x0 <= box[0] + 12 && x1 >= box[2] - 12 && y0 >= box[1] - 6 && y1 <= box[3] + 6;
  });
  const breaks = rowBreaks(all, rules, box, context);
  const edgesY = [-Infinity, ...breaks, Infinity];
  const rows: Item[][] = [];
  for (let index = 0; index + 1 < edgesY.length; index += 1) {
    const row = all.filter((item) => (item.box[1] + item.box[3]) / 2 >= edgesY[index] && (item.box[1] + item.box[3]) / 2 < edgesY[index + 1]);
    if (row.length) rows.push(row);
  }
  const columnOf = (item: Item) => columns.findIndex((column) => column.includes(item));
  const aligned = rows.length >= 2 && rows.filter((row) => new Set(row.map(columnOf)).size >= 2).length >= rows.length * 0.5;
  const groups = (aligned ? rows : [all]).flatMap((group) => splitBaselines(group, columns, extents));
  for (const rule of rules) context.usedRules.add(rule);
  const middle = (rule: SourceRule) => (rule.box[1] + rule.box[3]) / 2;
  const ruleBelow = (bottom: number, next: number) => rules.find((rule) => middle(rule) >= bottom - 1 && middle(rule) <= next + 1);
  const ruleAbove = (top: number) => rules.find((rule) => middle(rule) <= top + 1 && middle(rule) >= top - context.body * 1.2);
  const line = (rule: SourceRule | undefined): Line | undefined => (rule ? { color: hex(rule.color), width: Math.max(0.5, Math.min(6, rule.box[3] - rule.box[1])) } : undefined);
  const widths = xs.slice(1).map((x, index) => Math.max(12, x - xs[index]));
  const boxes = groups.map((group) => group.map((item) => item.box).reduce(union));
  const above = ruleAbove(boxes[0][1]);
  const start = above ? middle(above) : Math.min(...groups[0].map(itemTop));
  let top = start;
  const tableRows: Row[] = groups.map((group, index) => {
    const groupBox = boxes[index];
    const below = ruleBelow(groupBox[3], boxes[index + 1]?.[1] ?? groupBox[3] + context.body * 1.2);
    const bottom = below ? middle(below) : Math.max(...group.map(itemBottom));
    const row: Row = {
      cells: columns.map((column, at): Cell => {
        const content = group.filter((item) => column.includes(item));
        const cellFrame: Box = [xs[at] + padding, top, xs[at + 1] - padding, bottom];
        return {
          span: 1,
          blocks: arrange(content, cellFrame, { ...context, align: aligns[at], wrap: extents[at][2] }, depth + 1),
          bottom: line(below),
          top: index === 0 ? line(above) : undefined,
        };
      }),
      height: below ? Math.max(0, bottom - top) : undefined,
    };
    top = bottom;
    return row;
  });
  const table: Table = { kind: "table", columns: widths, rows: tableRows, indent: xs[0] - frame[0], padding };
  return { table, top: start, bottom: top };
}

function stripBefore(block: Block): Block {
  return { ...block, before: 0 };
}

function gridTable(grid: Grid, frame: Box, context: Context, horizontal: Segment[], vertical: Segment[]): Table {
  const { xs, ys } = grid;
  const rows: Row[] = [];
  for (let r = 0; r < ys.length - 1; r += 1) {
    const cells: Cell[] = [];
    let c = 0;
    while (c < xs.length - 1) {
      const owner = grid.cells.find((cell) => cell.col === c && r >= cell.row && r < cell.row + cell.rows);
      if (!owner) {
        cells.push({ span: 1, blocks: [] });
        c += 1;
        continue;
      }
      const start = owner.row === r;
      const [x0, y0, x1, y1] = owner.box;
      const fill = context.page.fills.filter((item) => overlap(item.box, owner.box) >= area(owner.box) * 0.7).sort((a, b) => area(a.box) - area(b.box))[0];
      const content = start ? owner.items : [];
      const padded: Box = [x0 + padding, y0, x1 - padding, y1];
      const blocks = start ? arrange(content, padded, { ...context, align: undefined, wrap: undefined }, 1).map((block, order) => (order === 0 ? stripBefore(block) : block)) : [];
      const contentBox = content.length ? content.map((item) => item.box).reduce(union) : null;
      let valign: Cell["valign"] = "top";
      if (contentBox) {
        const above = contentBox[1] - y0;
        const below = y1 - contentBox[3];
        if (above > 4 && Math.abs(above - below) < Math.max(3, (y1 - y0) * 0.12)) valign = "center";
        else if (below < 3 && above > 8) valign = "bottom";
      }
      cells.push({
        span: owner.cols,
        merge: owner.rows > 1 ? (start ? "restart" : "continue") : undefined,
        blocks,
        fill: fill && fill.color !== 0xffffff && context.usedFills.add(fill) ? hex(fill.color) : undefined,
        top: drawnLine(horizontal, y0, x0, x1),
        bottom: drawnLine(horizontal, y1, x0, x1),
        left: drawnLine(vertical, x0, y0, y1),
        right: drawnLine(vertical, x1, y0, y1),
        valign,
      });
      c += owner.cols;
    }
    rows.push({ cells, height: Math.max(8, ys[r + 1] - ys[r]) });
  }
  const widths = xs.slice(1).map((x, index) => Math.max(6, x - xs[index]));
  return { kind: "table", columns: widths, rows, indent: xs[0] - frame[0], padding };
}

type Fragment = { line: SourceLine; x0: number; x1: number };

type TextRow = {
  fragments: Fragment[];
  box: Box;
  baseline: number;
  size: number;
  peak: number;
  bold: boolean;
  text: string;
};

function rowTop(row: TextRow, line = 1) {
  return row.baseline - row.peak * (ascent + (line - 1) * single);
}

function rowBottom(row: TextRow) {
  return row.baseline + row.peak * (single - ascent);
}

function toRows(lines: SourceLine[]) {
  const sorted = [...lines].sort((a, b) => baselineOf(a) - baselineOf(b) || a.box[0] - b.box[0]);
  const rows: TextRow[] = [];
  for (const line of sorted) {
    const baseline = baselineOf(line);
    const size = sizeOf(line);
    const row = rows.find((item) => Math.abs(item.baseline - baseline) <= Math.min(item.size, size) * 0.35 && !item.fragments.some((f) => overlap(f.line.box, line.box) > 0));
    const fragment = { line, x0: line.box[0], x1: line.box[2] };
    if (row) {
      row.fragments.push(fragment);
      row.fragments.sort((a, b) => a.x0 - b.x0);
      row.box = union(row.box, line.box);
    } else {
      rows.push({ fragments: [fragment], box: line.box, baseline, size, peak: size, bold: false, text: "" });
    }
  }
  for (const row of rows) {
    row.text = row.fragments.map((fragment) => textOf(fragment.line)).join("\t");
    const spans = row.fragments.flatMap((fragment) => fragment.line.spans).filter((span) => span.text.trim());
    row.bold = spans.length > 0 && spans.every((span) => span.bold);
    row.size = sizeOf({ box: row.box, spans });
    row.peak = peakOf(spans);
  }
  return rows.sort((a, b) => a.baseline - b.baseline);
}

type Marker = { format: ListFormat; suffix: "." | ")"; number: number; length: number; marker: string; weak: boolean };

const bulletPattern = /^([•●◦○▪■□▫◆◇►▸‣⁃∙·✓✔➢➤→\-–—*])(\s+|\t)/;
const orderedPattern = /^\(?(\d{1,3}|[a-z]|[ivxlc]{1,5}|[A-Z])([.)])(\s+|\t|(?<=\d[.)])(?=\p{Lu}))(?=\S)/u;

function romanValue(text: string) {
  const values: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 };
  let total = 0;
  const lower = text.toLowerCase();
  for (let index = 0; index < lower.length; index += 1) {
    const value = values[lower[index]] ?? 0;
    const next = values[lower[index + 1]] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
}

function markerOf(text: string): Marker | null {
  const bullet = bulletPattern.exec(text);
  if (bullet) {
    const weak = /[-–—*·]/.test(bullet[1]);
    return { format: "bullet", suffix: ".", number: 1, length: bullet[0].length, marker: bullet[1], weak };
  }
  const ordered = orderedPattern.exec(text);
  if (!ordered) return null;
  const [whole, value, suffix] = ordered;
  if (/^\d+$/.test(value)) return { format: "decimal", suffix: suffix as "." | ")", number: Number(value), length: whole.length, marker: value, weak: false };
  if (/^[ivxlc]+$/.test(value) && value !== "c" && (value.length > 1 || value === "i" || value === "v" || value === "x")) {
    return { format: "lowerRoman", suffix: suffix as "." | ")", number: romanValue(value), length: whole.length, marker: value, weak: value.length === 1 };
  }
  if (/^[a-z]$/.test(value)) return { format: "lowerLetter", suffix: suffix as "." | ")", number: value.charCodeAt(0) - 96, length: whole.length, marker: value, weak: false };
  if (/^[A-Z]$/.test(value)) return { format: "upperLetter", suffix: suffix as "." | ")", number: value.charCodeAt(0) - 64, length: whole.length, marker: value, weak: true };
  return null;
}

function runsFor(spans: SourceSpan[], context: Context, rowBaseline: number, rowSize: number): Run[] {
  const runs: Run[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const family = spanFamily(span);
    const run: Run = { text: span.text };
    if (family && family !== context.font) run.font = family;
    if (Math.abs(span.size - context.body) >= 0.3) run.size = span.size;
    if (span.bold) run.bold = true;
    if (span.italic) run.italic = true;
    const color = textColor(span.color);
    if (color) run.color = color;
    if (span.size <= rowSize * 0.8 && span.text.trim().length <= 4) {
      if (span.baseline < rowBaseline - rowSize * 0.18) run.script = "super";
      else if (span.baseline > rowBaseline + rowSize * 0.1) run.script = "sub";
      if (run.script) run.size = undefined;
    }
    const link = context.page.links.find((item: SourceLink) => overlap(item.box, span.box) >= area(span.box) * 0.5);
    if (link) run.link = link.uri;
    for (const rule of context.page.rules) {
      if (context.usedRules.has(rule)) continue;
      const [rx0, ry0, rx1, ry1] = rule.box;
      if (ry1 - ry0 > 2.5 || rx1 - rx0 < (span.box[2] - span.box[0]) * 0.6) continue;
      const shared = Math.min(rx1, span.box[2]) - Math.max(rx0, span.box[0]);
      if (shared < (span.box[2] - span.box[0]) * 0.8) continue;
      const y = (ry0 + ry1) / 2;
      if (y >= span.baseline - 0.5 && y <= span.baseline + span.size * 0.3) {
        run.underline = true;
        context.usedRules.add(rule);
      } else if (y >= span.baseline - span.size * 0.45 && y <= span.baseline - span.size * 0.15) {
        run.strike = true;
        context.usedRules.add(rule);
      }
    }
    const fill = context.page.fills.find(
      (item: SourceFill) => overlap(item.box, span.box) >= area(span.box) * 0.8 && item.box[3] - item.box[1] <= span.size * 2.6 && item.box[2] - item.box[0] <= (span.box[2] - span.box[0]) * 3 + 20,
    );
    if (fill) {
      run.shade = hex(fill.color);
      context.usedFills.add(fill);
    }
    runs.push(run);
  }
  return runs;
}

function sameStyle(a: Run, b: Run) {
  return (
    a.font === b.font &&
    a.size === b.size &&
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.underline === !!b.underline &&
    !!a.strike === !!b.strike &&
    a.color === b.color &&
    a.shade === b.shade &&
    a.link === b.link &&
    a.script === b.script
  );
}

function compact(runs: Run[]) {
  const result: Run[] = [];
  for (const run of runs) {
    const last = result.at(-1);
    if (last && sameStyle(last, run)) last.text += run.text;
    else result.push({ ...run });
  }
  return result;
}

function rowRuns(row: TextRow, context: Context, tabbed: boolean) {
  const runs: Run[] = [];
  row.fragments.forEach((fragment, index) => {
    if (index > 0) {
      const previous = row.fragments[index - 1];
      const gap = fragment.x0 - previous.x1;
      runs.push({ text: gap > row.size * 1.2 && tabbed ? "\t" : gap > row.size * 0.12 || markerOnly.test(textOf(previous.line)) ? " " : "" });
    }
    runs.push(...runsFor(fragment.line.spans, context, row.baseline, row.size));
  });
  return runs.filter((run) => run.text);
}

type Draft = { rows: TextRow[]; marker: Marker | null; textStart: number; inline?: boolean };

function firstWordWidth(row: TextRow) {
  const word = row.text.trim().split(/\s+/)[0] ?? "";
  const width = row.box[2] - row.box[0];
  return (width * word.length) / Math.max(1, row.text.length);
}

function draftParagraphs(rows: TextRow[], frame: Box, context: Context) {
  const drafts: Draft[] = [];
  const gaps: number[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    if (Math.abs(rows[index].size - rows[index - 1].size) < 0.5) gaps.push(rows[index].box[1] - rows[index - 1].box[3]);
  }
  const usual = Math.max(0, median(gaps, rows[0]?.size * 0.25 || 2));
  const markers = rows.map((row) => markerOf(row.text));
  for (const [index, row] of rows.entries()) {
    let marker = markers[index];
    if (marker?.weak) {
      const peers = markers.filter((other, at) => other && other.marker === marker!.marker && Math.abs(rows[at].box[0] - row.box[0]) < 3).length;
      if (peers < 2) marker = null;
    }
    if (marker && row.size > context.body * 1.15) marker = null;
    const current = drafts.at(-1);
    const startNew = () => {
      const first = row.fragments[0];
      let textStart = row.box[0];
      if (marker) {
        if (row.fragments.length > 1 && textOf(first.line).trim().length <= marker.length + 1) textStart = row.fragments[1].x0;
        else textStart = first.x0 + ((first.x1 - first.x0) * marker.length) / Math.max(1, textOf(first.line).length);
      }
      drafts.push({ rows: [row], marker, textStart });
    };
    if (!current || marker || row.fragments.length > 1 && !marker) {
      startNew();
      continue;
    }
    const last = current.rows.at(-1)!;
    if (last.fragments.length > 1 && !current.marker) {
      startNew();
      continue;
    }
    const gap = row.box[1] - last.box[3];
    const right = Math.max(...current.rows.map((item) => item.box[2]), current.rows.length === 1 ? (context.wrap ?? frame[2]) : -Infinity);
    const sizeChange = Math.abs(row.size - last.size) > last.size * 0.15;
    const tooFar = gap > Math.max(last.size * 0.55, usual * 1.7 + 1.5);
    const centered = Math.abs((row.box[0] + row.box[2]) / 2 - (frame[0] + frame[2]) / 2) < 4 && Math.abs((last.box[0] + last.box[2]) / 2 - (frame[0] + frame[2]) / 2) < 4 && row.box[0] > frame[0] + 12;
    const shortLast = !centered && last.box[2] < right - (firstWordWidth(row) + row.size * 0.6);
    const inline = Boolean(current.marker) && (current.inline ?? current.rows.length === 1) && Math.abs(row.box[0] - current.rows[0].box[0]) <= 2.5;
    const left = current.marker ? (inline ? current.rows[0].box[0] : current.textStart) : Math.min(...current.rows.slice(current.rows.length > 1 ? 1 : 0).map((item) => item.box[0]));
    const firstIndent = current.rows.length === 1 && !current.marker && row.box[0] < last.box[0] - 2 && last.box[0] - row.box[0] < 60;
    const shifted = !centered && !firstIndent && Math.abs(row.box[0] - left) > 2.5;
    const boldChange = row.bold !== last.bold && (row.bold || last.bold) && Math.abs(gap) > 0;
    if (sizeChange || tooFar || shortLast || shifted || boldChange) startNew();
    else {
      if (current.marker) current.inline = inline;
      current.rows.push(row);
    }
  }
  return drafts;
}

const keptHyphen = /(^|[\s(])(non|self|co|ex|pre|post|anti|multi|cross|well|semi|inter|intra|sub|super|ultra|mid|pro|vice|auto|bi|tri|socio|neo|pseudo|quasi|full|half|high|low|long|short|top|all|out|over|under|e|x)-$/i;

function joinRows(rows: TextRow[], context: Context, broken: boolean) {
  const runs: Run[] = [];
  rows.forEach((row, index) => {
    const own = rowRuns(row, context, rows.length === 1 || broken);
    if (index > 0 && own.length) {
      const last = runs.at(-1);
      if (broken) runs.push({ ...own[0], text: "\n", link: undefined, underline: undefined });
      else if (last && /[A-Za-zÀ-ÿ][-\u00AD]$/.test(last.text) && /^[a-zà-ÿ]/.test(own[0].text)) {
        if (last.text.endsWith("\u00AD") || !keptHyphen.test(last.text)) last.text = last.text.slice(0, -1);
      } else if (last && !/\s$/.test(last.text) && !/^\s/.test(own[0].text)) runs.push({ ...own[0], text: " ", link: undefined, underline: undefined });
    }
    runs.push(...own);
  });
  return compact(runs);
}

function alignmentOf(rows: TextRow[], frame: Box): Paragraph["align"] {
  const frameCenter = (frame[0] + frame[2]) / 2;
  const width = frame[2] - frame[0];
  const centers = rows.map((row) => (row.box[0] + row.box[2]) / 2);
  const left = Math.min(...rows.map((row) => row.box[0]));
  const right = Math.max(...rows.map((row) => row.box[2]));
  if (rows.length === 1) {
    const [row] = rows;
    if (Math.abs(centers[0] - frameCenter) < Math.max(4, width * 0.015) && row.box[0] > frame[0] + 12) return "center";
    if (Math.abs(row.box[2] - frame[2]) < 3 && row.box[0] > frame[0] + width * 0.35) return "right";
    return "left";
  }
  if (centers.every((center) => Math.abs(center - frameCenter) < 4) && rows.some((row) => row.box[0] > frame[0] + 10)) return "center";
  const body = rows.slice(0, -1);
  const flushRight = body.every((row) => right - row.box[2] < 2.5);
  const flushLeft = rows.slice(1).every((row) => Math.abs(row.box[0] - rows[1].box[0]) < 2.5);
  if (flushRight && flushLeft && rows.length >= 3 && right > frame[2] - Math.max(6, width * 0.04)) return "justify";
  if (rows.every((row) => right - row.box[2] < 2.5) && rows.some((row) => row.box[0] - left > 8)) return "right";
  return "left";
}

function decorate(paragraph: Paragraph, box: Box, frame: Box, context: Context, size: number) {
  const fill = context.page.fills
    .filter(
      (item) =>
        overlap(item.box, box) >= area(box) * 0.85 &&
        area(item.box) < context.page.width * context.page.height * 0.6 &&
        item.box[3] - item.box[1] > size * 1.8,
    )
    .sort((a, b) => area(a.box) - area(b.box))[0];
  if (fill && fill.color !== 0xffffff) {
    paragraph.shade = hex(fill.color);
    context.usedFills.add(fill);
  }
  for (const rule of context.page.rules) {
    if (context.usedRules.has(rule)) continue;
    const [x0, y0, x1, y1] = rule.box;
    const vertical = y1 - y0 > x1 - x0;
    if (vertical && x1 <= box[0] - 0.5 && x1 >= box[0] - 26 && Math.min(y1, box[3]) - Math.max(y0, box[1]) >= (box[3] - box[1]) * 0.6) {
      paragraph.borderLeft = { color: hex(rule.color), width: Math.min(6, x1 - x0) };
      context.usedRules.add(rule);
    } else if (!vertical && y0 >= box[3] - 1 && y0 <= box[3] + size * 1.2 && x1 - x0 >= (frame[2] - frame[0]) * 0.5 && x0 <= box[0] + 4) {
      paragraph.borderBottom = { color: hex(rule.color), width: Math.min(6, Math.max(0.5, y1 - y0)) };
      context.usedRules.add(rule);
    }
  }
}

function wrapEdge(rows: TextRow[]) {
  const lower = Math.max(...rows.map((row) => row.box[2]));
  const limits = rows.slice(0, -1).map((row, index) => row.box[2] + row.size * 0.28 + firstWordWidth(rows[index + 1]));
  const upper = Math.min(...limits);
  return upper > lower ? lower + Math.min(upper - lower, 24) / 2 : lower + 1;
}

function fitWidth(paragraph: Paragraph, rows: TextRow[], frame: Box) {
  if (rows.length < 2) return;
  const edge = wrapEdge(rows);
  if (paragraph.align === "center") {
    const left = Math.min(...rows.map((row) => row.box[0]));
    const width = edge - left;
    const room = (frame[2] - frame[0] - width) / 2;
    if (room > 3) {
      paragraph.indent = (paragraph.indent ?? 0) + room;
      paragraph.right = room;
    }
    return;
  }
  if (paragraph.align === "right") return;
  const right = frame[2] - edge;
  if (right > 3) paragraph.right = right;
}

function paragraphFromDraft(draft: Draft, frame: Box, context: Context, before: number): Paragraph {
  const { rows } = draft;
  const box = rows.map((row) => row.box).reduce(union);
  const size = median(rows.map((row) => row.size), context.body);
  const align = draft.marker ? undefined : rows.length === 1 && context.align ? context.align : alignmentOf(rows, frame);
  const broken = rows.length > 1 && (align === "center" || align === "right" || size >= context.body * 1.3);
  let runs = joinRows(rows, context, broken);
  const paragraph: Paragraph = { kind: "paragraph", runs, before };
  if (draft.marker) {
    let remaining = draft.marker.length;
    runs = runs
      .map((run) => {
        if (remaining <= 0) return run;
        const cut = Math.min(remaining, run.text.length);
        remaining -= cut;
        return { ...run, text: run.text.slice(cut) };
      })
      .filter((run) => run.text);
    if (runs[0]) runs[0] = { ...runs[0], text: runs[0].text.replace(/^[\s\t]+/, "") };
    paragraph.runs = runs.filter((run) => run.text);
    paragraph.indent = Math.max(0, (draft.inline ? rows[0].box[0] : draft.textStart) - frame[0]);
    paragraph.firstLine = draft.inline ? 0 : -Math.max(0, draft.textStart - rows[0].box[0]);
    const list = context.lists;
    const marker = draft.marker;
    const open = list.open;
    let id: number;
    if (
      open &&
      open.format === marker.format &&
      Math.abs(open.x - rows[0].box[0]) < 4 &&
      (marker.format === "bullet" || marker.number === open.number + 1)
    ) {
      id = open.id;
    } else {
      list.next += 1;
      id = list.next;
    }
    list.open = { id, format: marker.format, level: 0, number: marker.number, x: rows[0].box[0] };
    const item: ListItem = { id, level: 0, format: marker.format, start: marker.number, suffix: marker.suffix, marker: marker.marker, inline: draft.inline };
    paragraph.list = item;
  } else {
    paragraph.align = align;
    if (paragraph.align === "left" || paragraph.align === "justify") {
      const restLeft = rows.length > 1 ? Math.min(...rows.slice(1).map((row) => row.box[0])) : rows[0].box[0];
      paragraph.indent = Math.max(0, restLeft - frame[0]);
      if (rows.length > 1) paragraph.firstLine = rows[0].box[0] - restLeft;
    }
  }
  if (paragraph.align !== "justify" && !broken) fitWidth(paragraph, rows, frame);
  if (rows.length > 1) {
    const pitches = rows.slice(1).map((row, index) => row.baseline - rows[index].baseline);
    const line = median(pitches) / (size * single);
    if (line > 0.7 && line < 3.5) paragraph.line = Math.round(line * 100) / 100;
  }
  if (paragraph.runs.some((run) => run.text.includes("\t"))) {
    const tabs: Tab[] = [];
    for (const [index, row] of rows.entries()) {
      const markerAlone = index === 0 && draft.marker && row.fragments.length > 1 && textOf(row.fragments[0].line).trim().length <= draft.marker.length + 1;
      for (const fragment of row.fragments.slice(markerAlone ? 2 : 1)) {
        const rightAligned = Math.abs(fragment.x1 - frame[2]) < 4;
        const at = rightAligned ? fragment.x1 - frame[0] : fragment.x0 - frame[0];
        if (!tabs.some((tab) => Math.abs(tab.at - at) < 3)) tabs.push({ at, align: rightAligned ? "right" : "left" });
      }
    }
    if (tabs.length > 0) paragraph.tabs = tabs.sort((a, b) => a.at - b.at);
  }
  decorate(paragraph, box, frame, context, size);
  return paragraph;
}

function pictureBlock(picture: SourcePicture, frame: Box, before: number, bounds: Box): Picture {
  const [x0, y0, x1, y1] = picture.box;
  if (x0 < bounds[0] - 4 || x1 > bounds[2] + 4) {
    return { kind: "picture", data: picture.data, type: picture.type, width: x1 - x0, height: y1 - y0, anchor: { x: x0, y: y0, behind: false } };
  }
  let width = x1 - x0;
  let height = y1 - y0;
  const limit = Math.max(24, frame[2] - frame[0]);
  if (width > limit) {
    height *= limit / width;
    width = limit;
  }
  const center = (x0 + x1) / 2;
  const frameCenter = (frame[0] + frame[2]) / 2;
  let align: Picture["align"] = "left";
  if (Math.abs(center - frameCenter) < Math.max(8, (frame[2] - frame[0]) * 0.04) && width < limit * 0.95) align = "center";
  else if (Math.abs(x1 - frame[2]) < 6 && x0 > frame[0] + 20) align = "right";
  return {
    kind: "picture",
    data: picture.data,
    type: picture.type,
    width,
    height,
    align,
    indent: align === "left" ? Math.max(0, x0 - frame[0]) : 0,
    before,
  };
}

function flowBlocks(items: Item[], frame: Box, context: Context, start: number | null) {
  const blocks: Block[] = [];
  const sorted = [...items].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
  let bottom = start;
  let pending: SourceLine[] = [];
  const spacing = (top: number) => (bottom === null ? Math.max(0, top - frame[1]) : Math.max(0, top - bottom));
  const flushLines = () => {
    if (pending.length === 0) return;
    const rows = toRows(pending);
    for (const draft of draftParagraphs(rows, frame, context)) {
      const box = draft.rows.map((row) => row.box).reduce(union);
      const paragraph = paragraphFromDraft(draft, frame, context, 0);
      paragraph.before = spacing(rowTop(draft.rows[0], paragraph.line ?? 1));
      if (!draft.marker) context.lists.open = context.lists.open && box[0] > context.lists.open.x + 4 ? context.lists.open : undefined;
      blocks.push(paragraph);
      bottom = rowBottom(draft.rows.at(-1)!);
    }
    pending = [];
  };
  for (const item of sorted) {
    if (item.kind === "line") {
      pending.push(item.line);
      continue;
    }
    flushLines();
    if (item.kind === "picture") {
      const picture = pictureBlock(item.picture, frame, spacing(item.box[1]), context.bounds);
      blocks.push(picture);
      if (!picture.anchor) bottom = item.box[3];
    } else {
      const table = gridTable(item.grid, frame, context, context.horizontal, context.vertical);
      table.before = spacing(item.box[1]);
      blocks.push(table);
      bottom = item.box[3];
    }
  }
  flushLines();
  return { blocks, bottom };
}

function alignsOf(rows: TextRow[]) {
  const near = (values: number[]) => Math.max(...values) - Math.min(...values) <= 3;
  const aligns: ("left" | "center" | "right")[] = [];
  if (near(rows.map((row) => row.box[0]))) aligns.push("left");
  if (near(rows.map((row) => (row.box[0] + row.box[2]) / 2))) aligns.push("center");
  if (near(rows.map((row) => row.box[2]))) aligns.push("right");
  return aligns;
}

function follows(rows: TextRow[], row: TextRow) {
  const last = rows[rows.length - 1];
  const size = Math.max(row.size, last.size);
  const pitch = row.baseline - last.baseline;
  if (Math.abs(row.size - last.size) > Math.max(0.5, size * 0.05) || pitch < size * 0.8 || pitch > size * 1.9) return undefined;
  if (rows.length > 1 && Math.abs(pitch - (last.baseline - rows[rows.length - 2].baseline)) > size * 0.15) return undefined;
  const shared = Math.min(row.box[2], last.box[2]) - Math.max(row.box[0], last.box[0]);
  if (shared < Math.min(row.box[2] - row.box[0], last.box[2] - last.box[0]) * 0.5) return undefined;
  return alignsOf([...rows, row]).length > 0 ? pitch : undefined;
}

function framedParagraph(rows: TextRow[], page: SourcePage, context: Context): Paragraph {
  const box = rows.map((row) => row.box).reduce(union);
  const size = median(rows.map((row) => row.size), context.body);
  const aligns = alignsOf(rows);
  const body = rows.slice(0, -1);
  const justified = rows.length >= 3 && aligns.includes("left") && body.every((row) => Math.abs(row.box[2] - body[0].box[2]) <= 3);
  const middle = (box[0] + box[2]) / 2;
  const centered = Math.abs(middle - page.width / 2) <= Math.max(4, page.width * 0.01);
  const align = justified ? "justify" : aligns.includes("center") && (centered || !aligns.includes("left")) ? "center" : aligns.includes("left") ? "left" : "right";
  const pitches = rows.slice(1).map((row, index) => row.baseline - rows[index].baseline);
  const ratio = rows.length > 1 ? median(pitches) / (size * single) : 1;
  const line = ratio > 0.7 && ratio < 3.5 ? Math.round(ratio * 100) / 100 : 1;
  const natural = box[2] - box[0];
  const width = justified ? natural + 2 : natural * 1.2 + size;
  const x = align === "center" ? middle - width / 2 : align === "right" ? box[2] - width : box[0];
  const paragraph: Paragraph = { kind: "paragraph", runs: joinRows(rows, context, !justified), align, frame: { x, y: Math.max(0, rowTop(rows[0], line)), width } };
  if (line !== 1) paragraph.line = line;
  return paragraph;
}

function designedBlocks(page: SourcePage, lines: SourceLine[], context: Context): Block[] {
  const blocks: Block[] = page.pictures.map((picture) => ({
    kind: "picture",
    data: picture.data,
    type: picture.type,
    width: picture.box[2] - picture.box[0],
    height: picture.box[3] - picture.box[1],
    anchor: { x: picture.box[0], y: picture.box[1], behind: true },
  }));
  const groups: TextRow[][] = [];
  const rows = lines.map((line) => toRows([line])[0]).sort((a, b) => a.baseline - b.baseline || a.box[0] - b.box[0]);
  for (const row of rows) {
    let best: TextRow[] | undefined;
    let closest = Infinity;
    for (const group of groups) {
      const pitch = follows(group, row);
      if (pitch !== undefined && pitch < closest) {
        best = group;
        closest = pitch;
      }
    }
    if (best) best.push(row);
    else groups.push([row]);
  }
  const boxed = groups.map((group) => ({ group, box: group.map((row) => row.box).reduce(union) }));
  boxed.sort((a, b) => {
    const shared = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]);
    return shared > Math.min(a.box[3] - a.box[1], b.box[3] - b.box[1]) * 0.5 ? a.box[0] - b.box[0] : a.box[1] - b.box[1];
  });
  blocks.push(...boxed.map(({ group }) => framedParagraph(group, page, context)));
  return blocks;
}

const pageNumberPattern = /^(p[áa]g(ina)?\.?\s*|page\s*|-\s*)?(\d{1,4})(\s*(de|of|\/)\s*(\d{1,4}))?(\s*-)?$/i;

function zoneKey(text: string) {
  return text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
}

function backdropped(page: SourcePage) {
  return page.pictures.some((picture) => area(picture.box) > page.width * page.height * 0.5);
}

function findRunning(pages: { page: SourcePage; lines: SourceLine[] }[]) {
  const counts = new Map<string, number>();
  const variants = new Map<string, Set<string>>();
  const zone = (page: SourcePage, line: SourceLine) =>
    line.box[3] <= page.height * 0.1 ? "top" : line.box[1] >= page.height * 0.9 ? "bottom" : null;
  const open = pages.filter(({ page }) => !backdropped(page));
  for (const { page, lines } of open) {
    const seen = new Set<string>();
    for (const line of lines) {
      const where = zone(page, line);
      if (!where) continue;
      const key = `${where}:${zoneKey(textOf(line))}`;
      if (!seen.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
      seen.add(key);
      variants.set(key, (variants.get(key) ?? new Set()).add(textOf(line).trim()));
    }
  }
  const needed = Math.max(2, Math.ceil(open.length * 0.5));
  return pages.map(({ page, lines }) =>
    backdropped(page)
      ? []
      : lines.filter((line) => {
          const where = zone(page, line);
          if (!where) return false;
          const text = textOf(line).trim();
          if (pageNumberPattern.test(text)) return true;
          const key = `${where}:${zoneKey(text)}`;
          if (open.length < 2 || (counts.get(key) ?? 0) < needed) return false;
          return (variants.get(key)?.size ?? 0) <= 1 || pagedPattern.test(text);
        }),
  );
}

const pageWord = /(p[áa]g(ina)?\.?|page)\s*$/i;

const pagedPattern = /(p[áa]g(ina)?\.?|page)\s*\d/i;

function splitZones(page: SourcePage, lines: SourceLine[]) {
  return {
    top: lines.filter((line) => line.box[3] <= page.height * 0.1),
    bottom: lines.filter((line) => line.box[1] >= page.height * 0.9),
  };
}

function inBand(box: Box, band: Box, slack: number) {
  return box[1] >= band[1] - slack && box[3] <= band[3] + slack;
}

function zoneBox(page: SourcePage, lines: SourceLine[]): Box | null {
  if (lines.length === 0) return null;
  const text = lines.map((line) => line.box).reduce(union);
  return [...page.rules, ...page.fills].filter((item) => inBand(item.box, text, 10)).reduce((box, item) => union(box, item.box), text);
}

function displayedNumber(text: string) {
  const labelled = text.match(/(?:p[áa]g(?:ina)?\.?|page)\s*(\d{1,4})/i);
  if (labelled) return Number(labelled[1]);
  const alone = text.trim().match(pageNumberPattern);
  return alone ? Number(alone[3]) : null;
}

function pageOffset(running: SourceLine[][]) {
  const offsets = new Set<number>();
  running.forEach((lines, index) => {
    for (const line of lines) {
      const value = displayedNumber(textOf(line));
      if (value !== null) offsets.add(value - (index + 1));
    }
  });
  return offsets.size === 1 ? [...offsets][0] : 0;
}

function pageFields(blocks: Block[], number: number, total: number) {
  for (const block of blocks) {
    if (block.kind === "table") {
      for (const row of block.rows) for (const cell of row.cells) pageFields(cell.blocks, number, total);
      continue;
    }
    if (block.kind !== "paragraph") continue;
    const standalone = pageNumberPattern.test(block.runs.map((run) => run.text).join("").trim());
    let before = "";
    block.runs = block.runs.flatMap((run): Run[] => {
      const clean = { ...run, link: undefined };
      return clean.text
        .split(/(\d+)/)
        .filter((part) => part)
        .map((part) => {
          const context = before;
          before += part;
          if (!/^\d+$/.test(part)) return { ...clean, text: part };
          const value = Number(part);
          if (value === number && (standalone || pageWord.test(context))) return { ...clean, text: part, field: "page" as const };
          if (value === total && total > 1 && /\d+\s*(de|of|\/)\s*$/i.test(context) && (standalone || /(p[áa]g(ina)?\.?|page)\s*\d+\s*(de|of|\/)\s*$/i.test(context))) {
            return { ...clean, text: part, field: "pages" as const };
          }
          return { ...clean, text: part };
        });
    });
  }
}

function runningBlocks(page: SourcePage, lines: SourceLine[], sides: [number, number], style: { size: number; font: string }, number: number, total: number) {
  const box = zoneBox(page, lines);
  if (!box) return [];
  const zone: SourcePage = {
    ...page,
    lines,
    rules: page.rules.filter((rule) => inBand(rule.box, box, 1)),
    fills: page.fills.filter((fill) => inBand(fill.box, box, 1)),
    pictures: [],
  };
  const { items, horizontal, vertical, gridRules } = pageItems(zone, lines);
  const context: Context = {
    page: zone,
    body: style.size,
    font: style.font,
    usedRules: new Set(gridRules),
    usedFills: new Set(),
    lists: { next: 0 },
    horizontal,
    vertical,
    bounds: [0, 0, page.width, page.height],
  };
  const blocks = arrange(items, [sides[0], box[1], sides[1], box[3]], context);
  pageFields(blocks, number, total);
  return blocks;
}

function marginsOf(pages: { page: SourcePage; items: Item[] }[], header: Box | null, footer: Box | null, first: SourcePage): Margins {
  const lefts: number[] = [];
  const rights: number[] = [];
  const tops: number[] = [];
  const bottoms: number[] = [];
  for (const { page, items } of pages) {
    const placed = items.filter((item) => !(item.kind === "picture" && area(item.box) > page.width * page.height * 0.5));
    const content = placed.filter((item) => item.kind !== "picture");
    if (placed.length === 0) continue;
    const all = placed.map((item) => item.box).reduce(union);
    tops.push(all[1]);
    bottoms.push(page.height - all[3]);
    if (content.length === 0) continue;
    const box = content.map((item) => item.box).reduce(union);
    lefts.push(box[0]);
    rights.push(page.width - box[2]);
  }
  const clampSide = (value: number) => Math.min(108, Math.max(18, value));
  const low = (values: number[], share: number) => (values.length ? [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)] : 72);
  const left = clampSide(low(lefts, 0.1));
  const right = clampSide(low(rights, 0.1));
  let top = clampSide(low(tops, 0) - 2);
  let bottom = clampSide(low(bottoms, 0) - 2);
  const headerTop = header ? Math.max(12, header[1]) : 36;
  const footerBottom = footer ? Math.max(12, first.height - footer[3]) : 36;
  if (header) top = Math.max(top, header[3] + 4);
  if (footer) bottom = Math.max(bottom, first.height - footer[1] + 4);
  return { top, bottom, left, right, header: Math.min(headerTop, top - 6), footer: Math.min(footerBottom, bottom - 6) };
}

function decorations(page: SourcePage, context: Context): Picture[] {
  const covered = (box: Box) => page.pictures.some((picture) => inside(box, picture.box, 0.8));
  const shapes = [
    ...page.fills.filter((fill) => !context.usedFills.has(fill) && fill.color !== 0xffffff && Math.min(fill.box[2] - fill.box[0], fill.box[3] - fill.box[1]) >= 1),
    ...page.rules.filter((rule) => !context.usedRules.has(rule)),
  ].filter((shape) => !covered(shape.box));
  const unique = shapes.filter((shape, index) => !shapes.slice(0, index).some((other) => other.color === shape.color && inside(shape.box, other.box, 0.98)));
  return unique.map((shape) => ({
    kind: "picture",
    data: swatch(shape.color),
    type: "png",
    width: Math.max(0.5, shape.box[2] - shape.box[0]),
    height: Math.max(0.5, shape.box[3] - shape.box[1]),
    anchor: { x: shape.box[0], y: shape.box[1], behind: true },
  }));
}

function assignHeadings(pages: { blocks: Block[] }[], body: number) {
  const sizeOfParagraph = (paragraph: Paragraph) => {
    const counts = new Map<number, number>();
    for (const run of paragraph.runs) counts.set(run.size ?? body, (counts.get(run.size ?? body) ?? 0) + run.text.trim().length);
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? body;
  };
  const candidates: { paragraph: Paragraph; size: number }[] = [];
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.kind !== "paragraph" || block.list || block.frame) continue;
      const text = block.runs.map((run) => run.text).join("").trim();
      if (!text || text.length > 160 || /[.:;,]$/.test(text) && text.length > 60) continue;
      const size = sizeOfParagraph(block);
      if (size >= body * 1.18 && size >= body + 1.5) candidates.push({ paragraph: block, size });
    }
  }
  const sizes = [...new Set(candidates.map((candidate) => Math.round(candidate.size)))].sort((a, b) => b - a);
  for (const { paragraph, size } of candidates) {
    const rank = sizes.indexOf(Math.round(size));
    paragraph.heading = (Math.min(2, rank) + 1) as 1 | 2 | 3;
    paragraph.runs = paragraph.runs.map((run) => ({ ...run, size: run.size ?? body, bold: run.bold ?? false }));
  }
}

function scanned(page: SourcePage, scan: PageScan): SourcePage {
  return { ...page, lines: [], rules: [], fills: [], links: [], dots: [], pictures: [{ box: [0, 0, page.width, page.height], ...scan, figure: false }] };
}

export function buildWordDocument(source: SourceDocument, ocr: Map<number, OcrLine[]> = new Map(), scans: Map<number, PageScan> = new Map()): WordDocument {
  const pagesLines = source.pages.map((original, index) => {
    const scan = scans.get(index);
    const read = scan ? undefined : ocr.get(index);
    const page = scan ? scanned(original, scan) : read ? withoutStrokes(original, read) : original;
    return { page, lines: bulleted(page, read ? mergeOcr(page, read) : page.lines) };
  });
  const style = documentStyle(pagesLines.map(({ page, lines }) => ({ ...page, lines })));
  const running = findRunning(pagesLines);
  const zones = pagesLines.map(({ page }, index) => splitZones(page, running[index]));
  const lists: ListState = { next: 0 };
  const laid = pagesLines.map(({ page, lines }, index) => {
    const skip = new Set(running[index]);
    const boxes = [zoneBox(page, zones[index].top), zoneBox(page, zones[index].bottom)].filter((box): box is Box => box !== null);
    const outside = (box: Box) => !boxes.some((zone) => inBand(box, zone, 1));
    const bodyPage: SourcePage = boxes.length ? { ...page, rules: page.rules.filter((rule) => outside(rule.box)), fills: page.fills.filter((fill) => outside(fill.box)) } : page;
    const body = lines.filter((line) => !skip.has(line));
    if (page.designed) return { page: bodyPage, items: [], horizontal: [], vertical: [], gridRules: [], body };
    const { items, horizontal, vertical, gridRules } = pageItems(bodyPage, body);
    return { page: bodyPage, items, horizontal, vertical, gridRules, body };
  });
  const firstWithHeader = zones.findIndex((zone) => zone.top.length > 0);
  const firstWithFooter = zones.findIndex((zone) => zone.bottom.length > 0);
  const firstPage = source.pages[0] ?? ({ width: 595.3, height: 841.9 } as SourcePage);
  const headerBox = firstWithHeader >= 0 ? zoneBox(source.pages[firstWithHeader], zones[firstWithHeader].top) : null;
  const footerBox = firstWithFooter >= 0 ? zoneBox(source.pages[firstWithFooter], zones[firstWithFooter].bottom) : null;
  const margins = marginsOf(laid, headerBox, footerBox, firstPage);
  const pages = laid.map(({ page, items, horizontal, vertical, gridRules, body }) => {
    const frame: Box = [margins.left, margins.top, page.width - margins.right, page.height - margins.bottom];
    const context: Context = { page, body: style.size, font: style.font, usedRules: new Set(gridRules), usedFills: new Set(), lists, horizontal, vertical, bounds: frame };
    if (page.designed) return { width: page.width, height: page.height, blocks: designedBlocks(page, body, context) };
    const background = items.filter((item) => item.kind === "picture" && area(item.box) > page.width * page.height * 0.5);
    const blocks: Block[] = background.map((item) => {
      const picture = (item as Extract<Item, { kind: "picture" }>).picture;
      return { kind: "picture", data: picture.data, type: picture.type, width: item.box[2] - item.box[0], height: item.box[3] - item.box[1], anchor: { x: item.box[0], y: item.box[1], behind: true } };
    });
    const content = arrange(items.filter((item) => !background.includes(item)), frame, context);
    blocks.push(...decorations(page, context), ...content);
    return { width: page.width, height: page.height, blocks };
  });
  assignHeadings(pages, style.size);
  const offset = pageOffset(running);
  const total = source.pages.length;
  const sides: [number, number] = [margins.left, firstPage.width - margins.right];
  const header = firstWithHeader >= 0 ? runningBlocks(source.pages[firstWithHeader], zones[firstWithHeader].top, sides, style, firstWithHeader + 1 + offset, total) : [];
  const footer = firstWithFooter >= 0 ? runningBlocks(source.pages[firstWithFooter], zones[firstWithFooter].bottom, sides, style, firstWithFooter + 1 + offset, total) : [];
  const first =
    (header.length > 0 && firstWithHeader > 0) || (footer.length > 0 && firstWithFooter > 0)
      ? { header: firstWithHeader === 0 ? header : [], footer: firstWithFooter === 0 ? footer : [] }
      : undefined;
  return { title: source.title, font: style.font, size: style.size, margins, pages, header, footer, first, pageStart: offset ? 1 + offset : undefined };
}
