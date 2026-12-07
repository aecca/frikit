import { baseName } from "~/lib/files";
import type { Size } from "~/lib/geometry";

const runtime = "onnxruntime-web@1.31.1";
const detector = "ppocr-v6-tiny-det@2ba1506/inference.onnx";
const recognizer = "ppocr-v5-latin-rec@89d3a50";

export const runtimeFiles = {
  glue: `${runtime}/ort-wasm-simd-threaded.mjs`,
  binary: `${runtime}/ort-wasm-simd-threaded.wasm`,
};

export const downloads = [runtimeFiles.binary, detector, `${recognizer}/inference.onnx`, `${recognizer}/inference.yml`];

const largestArea = 4_000_000;
const largestSide = 8192;

const escapes: Record<string, string> = {
  "0": "\0",
  a: "\x07",
  b: "\b",
  t: "\t",
  "\t": "\t",
  n: "\n",
  v: "\v",
  f: "\f",
  r: "\r",
  e: "\x1b",
  " ": " ",
  '"': '"',
  "/": "/",
  "\\": "\\",
  N: "\x85",
  _: "\xa0",
  L: "\u2028",
  P: "\u2029",
};

const hexLengths: Record<string, number> = { x: 2, u: 4, U: 8 };

function doubleQuoted(inner: string) {
  let result = "";
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (char !== "\\") {
      result += char;
      continue;
    }
    const code = inner[index + 1];
    const length = hexLengths[code];
    if (length) {
      result += String.fromCodePoint(Number.parseInt(inner.slice(index + 2, index + 2 + length), 16));
      index += 1 + length;
    } else {
      result += escapes[code] ?? code;
      index += 1;
    }
  }
  return result;
}

function scalar(raw: string) {
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1).replaceAll("''", "'");
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) return doubleQuoted(raw.slice(1, -1));
  return raw.replace(/[ \t]+#.*$/, "").replace(/[ \t]+$/, "");
}

export function readDictionary(yaml: string) {
  const lines = yaml.split(/\r?\n/);
  const start = lines.findIndex((line) => /^[ \t]*character_dict:[ \t]*$/.test(line));
  if (start === -1) return [];
  const symbols: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const item = /^[ \t]*- (.*)$/.exec(line);
    if (!item) break;
    symbols.push(scalar(item[1]));
  }
  return symbols;
}

export function textName(filename: string) {
  return `${baseName(filename)}.txt`;
}

export function nextTurn(turns: number) {
  return (turns + 1) % 4;
}

export function workingSize(width: number, height: number): Size {
  const scale = Math.min(1, Math.sqrt(largestArea / (width * height)), largestSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type Corner = [number, number];
export type Line = { text: string; box: [Corner, Corner, Corner, Corner] };

type Item = { text: string; line: number; left: number; right: number; top: number; bottom: number };
type Row = Item[];
type Run = Item & { items: Row; height: number; middle: number; table: boolean };
type Region = { from: number; to: number; low: number; high: number; columns: boolean; paired: number; left: Item[]; right: Item[] };

const layout = {
  maxSkew: 0.35,
  sameRow: 0.5,
  band: 2,
  gutter: 1,
  corridor: 0.5,
  prose: 16,
  aligned: 0.25,
  similarHeight: 2,
  alignedShare: 0.6,
  stacked: 1.8,
  tableGap: 1.5,
  sameSize: 0.25,
  paragraphGap: 0.75,
  fontChange: 1.6,
  indent: 0.6,
  ragged: 8,
};

function distance(from: Corner, to: Corner) {
  return Math.hypot(to[0] - from[0], to[1] - from[1]);
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function heightOf(item: Item) {
  return item.bottom - item.top;
}

function length(text: string) {
  return [...text].length;
}

function skewOf(lines: Line[]) {
  const samples = lines
    .map(({ box: [a, b, c, d] }) => ({
      angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.atan2(c[1] - d[1], c[0] - d[0])) / 2,
      width: (distance(a, b) + distance(d, c)) / 2,
      height: (distance(a, d) + distance(b, c)) / 2,
    }))
    .filter((sample) => sample.width > 2 * sample.height && Math.abs(sample.angle) < layout.maxSkew)
    .sort((first, second) => first.angle - second.angle);
  const total = samples.reduce((sum, sample) => sum + sample.width, 0);
  let seen = 0;
  for (const sample of samples) {
    seen += sample.width;
    if (seen >= total / 2) return sample.angle;
  }
  return 0;
}

function straighten(lines: (Line & { line: number })[]): Item[] {
  const angle = skewOf(lines);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return lines.map(({ text, box, line }) => {
    const xs = box.map(([x, y]) => x * cos + y * sin);
    const ys = box.map(([x, y]) => y * cos - x * sin);
    return { text, line, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  });
}

function overlap(first: Item, second: Item) {
  return Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
}

function intoRows(items: Item[]): Row[] {
  const sorted = [...items].sort((first, second) => first.top + first.bottom - second.top - second.bottom);
  const rows: Row[] = [];
  for (const item of sorted) {
    const last = rows.at(-1);
    const joins = last?.some((other) => overlap(item, other) > layout.sameRow * Math.min(heightOf(item), heightOf(other)));
    if (last && joins) last.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => row.sort((first, second) => first.left - second.left));
}

function bands(rows: Row[], height: number) {
  const result: Row[][] = [];
  let bottom = -Infinity;
  for (const row of rows) {
    const top = Math.min(...row.map((item) => item.top));
    const last = result.at(-1);
    if (last && top - bottom <= layout.band * height) last.push(row);
    else result.push([row]);
    bottom = Math.max(bottom, ...row.map((item) => item.bottom));
  }
  return result;
}

function sideText(items: Item[]) {
  return items.map((item) => item.text).join(" ");
}

function isProse(sides: Item[][]) {
  const filled = sides.filter((items) => items.length > 0);
  return filled.length >= 2 && median(filled.map((items) => (items.length === 1 ? length(items[0].text) : 0))) >= layout.prose;
}

function aligned(left: Item[], right: Item[]) {
  const a = { top: Math.min(...left.map((item) => item.top)), bottom: Math.max(...left.map((item) => item.bottom)) };
  const b = { top: Math.min(...right.map((item) => item.top)), bottom: Math.max(...right.map((item) => item.bottom)) };
  const small = Math.min(a.bottom - a.top, b.bottom - b.top);
  const large = Math.max(a.bottom - a.top, b.bottom - b.top);
  const offset = Math.abs(a.top + a.bottom - b.top - b.bottom) / 2;
  return offset <= layout.aligned * small && large <= layout.similarHeight * small;
}

function narrow(row: Row, low: number, high: number): [number, number] | undefined {
  for (const item of row) {
    if (item.right <= low || item.left >= high) continue;
    if (item.left - low >= high - item.right) high = item.left;
    else low = item.right;
    if (high <= low) return undefined;
  }
  return [low, high];
}

function regionAt(rows: Row[], seed: number, gap: [number, number], height: number): Region | undefined {
  let [low, high] = gap;
  const fits = (row: Row) => {
    const found = narrow(row, low, high);
    if (!found || found[1] - found[0] < layout.corridor * height) return false;
    [low, high] = found;
    return true;
  };
  if (!fits(rows[seed])) return undefined;
  let from = seed;
  let to = seed;
  while (from > 0 && fits(rows[from - 1])) from -= 1;
  while (to < rows.length - 1 && fits(rows[to + 1])) to += 1;
  const sides = rows.slice(from, to + 1).map((row) => ({
    left: row.filter((item) => item.right <= low),
    right: row.filter((item) => item.left >= high),
  }));
  const lefts = sides.map((side) => side.left);
  const rights = sides.map((side) => side.right);
  const left = lefts.flat();
  const right = rights.flat();
  const paired = left.filter((item) => right.some((other) => overlap(item, other) > 0)).length;
  if (to === from || paired < 2) return undefined;
  const both = sides.filter((side) => side.left.length > 0 && side.right.length > 0);
  const alignedShare =
    both.filter((side) => aligned(side.left, side.right)).length /
    Math.min(lefts.filter((items) => items.length > 0).length, rights.filter((items) => items.length > 0).length);
  const sizes = both.map((side) => median([...side.left, ...side.right].map(heightOf)));
  const stacked = sizes.length > 1 && Math.max(...sizes) >= layout.stacked * Math.min(...sizes);
  return {
    from,
    to,
    low,
    high,
    columns: (isProse(lefts) && isProse(rights)) || alignedShare < layout.alignedShare || stacked,
    paired,
    left,
    right,
  };
}

function better(found: Region, best: Region, count: number) {
  const full = (region: Region) => region.from === 0 && region.to === count - 1;
  if (full(found) !== full(best)) return full(found);
  if (!full(found) && found.paired !== best.paired) return found.paired > best.paired;
  return found.high - found.low > best.high - best.low;
}

function openings(items: Item[], height: number) {
  const sorted = [...items].sort((first, second) => first.left - second.left);
  const result: [number, number][] = [];
  let right = sorted[0].right;
  for (const item of sorted.slice(1)) {
    if (item.left - right >= layout.gutter * height) result.push([right, item.left]);
    right = Math.max(right, item.right);
  }
  return result;
}

function bestRegion(rows: Row[], height: number) {
  let best: Region | undefined;
  const consider = (seed: number, gap: [number, number]) => {
    const found = regionAt(rows, seed, gap, height);
    if (found && (!best || better(found, best, rows.length))) best = found;
  };
  for (const gap of openings(rows.flat(), height)) consider(0, gap);
  rows.forEach((row, index) => {
    row.forEach((item, position) => {
      if (position === 0) return;
      const previous = row[position - 1];
      if (item.left - previous.right < layout.gutter * Math.min(heightOf(item), heightOf(previous))) return;
      consider(index, [previous.right, item.left]);
    });
  });
  return best;
}

function arrange(items: Item[]): Row[][] {
  const rows = intoRows(items);
  const height = median(items.map(heightOf));
  const parts = bands(rows, height);
  if (parts.length > 1) return parts.flatMap((part) => arrange(part.flat()));
  const region = bestRegion(rows, height);
  if (!region) return [rows];
  const above = rows.slice(0, region.from).flat();
  const below = rows.slice(region.to + 1).flat();
  const middle = region.columns ? [...arrange(region.left), ...arrange(region.right)] : [rows.slice(region.from, region.to + 1)];
  return [...(above.length > 0 ? arrange(above) : []), ...middle, ...(below.length > 0 ? arrange(below) : [])];
}

function runOf(row: Row): Run {
  const height = median(row.map(heightOf));
  return {
    text: sideText(row),
    line: row[0].line,
    items: row,
    left: Math.min(...row.map((item) => item.left)),
    right: Math.max(...row.map((item) => item.right)),
    top: Math.min(...row.map((item) => item.top)),
    bottom: Math.max(...row.map((item) => item.bottom)),
    height,
    middle: median(row.map((item) => (item.top + item.bottom) / 2)),
    table: row.some((item, index) => index > 0 && item.left - row[index - 1].right > layout.tableGap * height),
  };
}

function spaced(previous: Run, next: Run, typical: number) {
  const size = (run: Run) => (Math.abs(run.height - typical) <= layout.sameSize * typical ? typical : run.height);
  const gap = next.middle - previous.middle - (size(previous) + size(next)) / 2;
  return gap > layout.paragraphGap * Math.max(size(previous), size(next));
}

function startsParagraph(paragraph: Run[], next: Run, typical: number) {
  const previous = paragraph[paragraph.length - 1];
  const height = Math.min(previous.height, next.height);
  if (previous.table || next.table) return true;
  if (spaced(previous, next, typical)) return true;
  if (Math.max(previous.height, next.height) > layout.fontChange * height) return true;
  if (paragraph.length === 1) return next.left - previous.left > layout.indent * height;
  return Math.abs(next.left - Math.min(...paragraph.slice(1).map((run) => run.left))) > layout.indent * height;
}

function advanceOf(run: Run) {
  return (run.right - run.left) / Math.max(1, length(run.text));
}

function fits(previous: Run, next: Run, right: number) {
  return right - previous.right >= advanceOf(next) * (length(next.text.split(" ")[0]) + 1);
}

function atMargin(previous: Run, next: Run, block: Run[]) {
  const tolerance = layout.indent * previous.height;
  if (Math.abs(next.left - previous.left) > tolerance) return false;
  const column = block.filter((run) => Math.abs(run.left - previous.left) <= tolerance);
  const margin = Math.max(...column.map((run) => run.right));
  if (fits(previous, next, margin)) return false;
  const ragged = layout.ragged * advanceOf(previous);
  return column.some((run) => run !== previous && run !== next && margin - run.right < ragged);
}

function continues(text: string, next: string) {
  return !/^\p{Lu}/u.test(next) || /[.!?…:;»")]$/u.test(text);
}

function centered(run: Run, block: Run[]) {
  const tolerance = layout.indent * run.height;
  const left = Math.min(...block.map((other) => other.left));
  const right = Math.max(...block.map((other) => other.right));
  return run.left - left > tolerance && right - run.right > tolerance && Math.abs(run.left + run.right - left - right) / 2 <= tolerance;
}

class Writer {
  text = "";
  readonly spans: (OcrSpan | undefined)[] = [];
  private last: number | undefined;

  write(separator: string) {
    this.text += separator;
  }

  run(run: Run) {
    run.items.forEach((item, index) => {
      if (index > 0) this.text += " ";
      const start = this.text.length;
      this.text += item.text;
      this.spans[item.line] = { start, end: this.text.length, hyphen: false };
      this.last = item.line;
    });
  }

  joinWord() {
    this.text = this.text.slice(0, -1);
    const span = this.last === undefined ? undefined : this.spans[this.last];
    if (!span) return;
    span.end -= 1;
    span.hyphen = true;
  }
}

function joinParagraph(runs: Run[], block: Run[], writer: Writer) {
  const right = Math.max(...runs.map((run) => run.right));
  writer.run(runs[0]);
  for (let index = 1; index < runs.length; index += 1) {
    const previous = runs[index - 1];
    const next = runs[index];
    const wrapped =
      centered(previous, block) && centered(next, block)
        ? /^\p{Ll}/u.test(next.text)
        : atMargin(previous, next, block) || (!fits(previous, next, right) && continues(writer.text, next.text));
    if (!wrapped) writer.write("\n");
    else if (/\p{L}-$/u.test(writer.text) && /^\p{Ll}/u.test(next.text)) writer.joinWord();
    else writer.write(" ");
    writer.run(next);
  }
}

function blockText(rows: Row[], writer: Writer) {
  const runs = rows.map(runOf);
  const typical = median(runs.map((run) => run.height));
  const paragraphs: Run[][] = [];
  for (const run of runs) {
    const current = paragraphs.at(-1);
    if (current && !startsParagraph(current, run, typical)) current.push(run);
    else paragraphs.push([run]);
  }
  paragraphs.forEach((paragraph, index) => {
    if (index > 0) {
      const previous = paragraphs[index - 1][paragraphs[index - 1].length - 1];
      const next = paragraph[0];
      const blank = !(previous.table && next.table) && spaced(previous, next, typical);
      writer.write(blank ? "\n\n" : "\n");
    }
    joinParagraph(paragraph, runs, writer);
  });
}

function digits(word: string) {
  if (!/\d/.test(word) || !/^[($€£-]*[\doO.,:/%-]+[;!?)]*$/.test(word) || /^\d{1,2}[oO]\.?$/.test(word)) return word;
  return word.replace(/[oO]/g, "0");
}

export function cleanLine(text: string) {
  return text.replaceAll("\u3000", " ").replace(/\s+/g, " ").trim().split(" ").map(digits).join(" ");
}

export type OcrSpan = { start: number; end: number; hyphen: boolean };

export function composeSpans(lines: Line[]) {
  const writer = new Writer();
  const items = straighten(lines.map((line, index) => ({ ...line, text: cleanLine(line.text), line: index })).filter((line) => line.text));
  if (items.length > 0) {
    arrange(items).forEach((rows, index) => {
      if (index > 0) writer.write("\n\n");
      blockText(rows, writer);
    });
  }
  return { text: writer.text, spans: writer.spans };
}

export function composeText(lines: Line[]) {
  return composeSpans(lines).text;
}

export type OcrBox = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  span?: OcrSpan;
};

export function normalizeLines(lines: Line[], width: number, height: number, spans: readonly (OcrSpan | undefined)[] = []): OcrBox[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const result: OcrBox[] = [];
  for (const [index, line] of lines.entries()) {
    const text = cleanLine(line.text);
    if (!text) continue;
    const xs = line.box.map(([x]) => x);
    const ys = line.box.map(([, y]) => y);
    const minX = Math.max(0, Math.min(...xs));
    const maxX = Math.min(w, Math.max(...xs));
    const minY = Math.max(0, Math.min(...ys));
    const maxY = Math.min(h, Math.max(...ys));
    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw <= 0 || bh <= 0) continue;
    const span = spans[index];
    result.push({ text, x: minX / w, y: minY / h, width: bw / w, height: bh / h, ...(span ? { span } : {}) });
  }
  return result;
}
