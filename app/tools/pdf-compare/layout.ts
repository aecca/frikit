import type { SourceItem, SourcePage } from "./extract";

export type Box = { page: number; x: number; y: number; w: number; h: number };

export type Measure = (char: string, family: string) => number;

type Item = SourceItem & { page: number };

type Piece = { start: number; end: number; item: number; raw: number; map: Int32Array | null };

type Line = {
  page: number;
  text: string;
  pieces: Piece[];
  soft: boolean;
  top: number;
  bottom: number;
};

type Lines = { pages: { width: number; height: number }[]; items: Item[]; lines: Line[]; byPage: number[][] };

export type Stream = {
  text: string;
  pieces: Piece[];
  starts: Int32Array;
  ends: Int32Array;
  keys: string[];
};

export type Layout = {
  pages: { width: number; height: number }[];
  items: Item[];
  body: Stream;
  furniture: Stream;
  textless: number[];
  words: number;
  repeated: boolean;
};

type Templates = { keys: Set<string>; counters: Set<string>; numbers: Map<string, number[]> };

const plain = /^[\x20-\x7e]*$/;
const unusual = /[\u00ad\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060\ufeff]/;
const invisible = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u200b-\u200f\u2060\ufeff]/g;
const clusters = /\P{M}\p{M}*|\p{M}+/gu;
const tokenPattern = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’ʼ\u2010\u2011][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const wordLike = /[\p{L}\p{N}]/u;
const hyphens = "-\u2010\u2011";
const zoneShare = 0.2;
const zoneLines = 3;
const pageNumber =
  /^[-–—|·•.\s]*(?:(?:p[áa]g(?:ina)?|p|page|hoja|folha|folio)\.?\s*)?#(?:\s*(?:\/|de|of|do|da)\s*#)?[-–—|·•.\s]*$/u;

function normalize(raw: string): { text: string; map: Int32Array | null } {
  if (plain.test(raw)) return { text: raw, map: null };
  if (raw.normalize("NFKC") === raw && !unusual.test(raw)) return { text: raw, map: null };
  let text = "";
  const map: number[] = [];
  for (const match of raw.matchAll(clusters)) {
    const cluster = match[0];
    const start = match.index;
    const out = cluster === "\u00ad" ? "" : cluster.normalize("NFKC").replace(invisible, "").replace(/\s/gu, " ");
    for (let index = 0; index < out.length; index++) map.push(start, start + cluster.length);
    text += out;
  }
  return { text, map: Int32Array.from(map) };
}

function sameLine(reference: Item, item: Item) {
  if (Math.abs(reference.cos - item.cos) > 0.05 || Math.abs(reference.sin - item.sin) > 0.05) return false;
  const across = (item.x - reference.x) * reference.sin - (item.y - reference.y) * reference.cos;
  return Math.abs(across) <= 0.6 * Math.max(reference.size, item.size);
}

function gapAfter(previous: Item, item: Item) {
  return (item.x - previous.x) * previous.cos + (item.y - previous.y) * previous.sin - previous.width;
}

function itemBounds(item: Item, from: number, to: number) {
  const up = item.ascent * item.size;
  const down = (1 - item.ascent) * item.size;
  const x0 = item.x + item.cos * from;
  const y0 = item.y + item.sin * from;
  const x1 = item.x + item.cos * to;
  const y1 = item.y + item.sin * to;
  const xs = [x0 + item.sin * up, x1 + item.sin * up, x0 - item.sin * down, x1 - item.sin * down];
  const ys = [y0 - item.cos * up, y1 - item.cos * up, y0 + item.cos * down, y1 + item.cos * down];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

type Draft = { line: Line; reference: Item; last: Item; space: boolean };

function finish(draft: Draft | null, lines: Line[]) {
  if (draft && draft.line.text.trim()) lines.push(draft.line);
}

function readLines(source: SourcePage[]): Lines {
  const items: Item[] = [];
  const lines: Line[] = [];
  const byPage: number[][] = [];
  source.forEach((page, pageIndex) => {
    const first = lines.length;
    let draft: Draft | null = null;
    let broken = true;
    for (const sourceItem of page.items) {
      const item: Item = { ...sourceItem, page: pageIndex };
      const index = items.push(item) - 1;
      if (!item.text.trim()) {
        if (draft && item.text.length > 0) draft.space = true;
        if (item.eol) broken = true;
        continue;
      }
      const { text, map } = normalize(item.text);
      if (!text.trim()) continue;
      const continues = draft !== null && !broken && sameLine(draft.reference, item) && gapAfter(draft.last, item) > -item.size;
      if (!continues || !draft) {
        finish(draft, lines);
        draft = {
          line: { page: pageIndex, text: "", pieces: [], soft: false, top: Infinity, bottom: -Infinity },
          reference: item,
          last: item,
          space: false,
        };
      } else {
        const line = draft.line;
        const spaced = /\s$/.test(line.text) || /^\s/.test(text);
        if (!spaced && (draft.space || gapAfter(draft.last, item) > 0.15 * Math.max(item.size, draft.last.size))) line.text += " ";
      }
      const line = draft.line;
      line.pieces.push({ start: line.text.length, end: line.text.length + text.length, item: index, raw: 0, map });
      line.text += text;
      line.soft = item.text.trimEnd().endsWith("\u00ad");
      const bounds = itemBounds(item, 0, item.width);
      line.top = Math.min(line.top, bounds.top);
      line.bottom = Math.max(line.bottom, bounds.bottom);
      draft.last = item;
      draft.space = false;
      broken = item.eol;
    }
    finish(draft, lines);
    byPage.push(Array.from({ length: lines.length - first }, (_, offset) => first + offset));
  });
  return { pages: source.map((page) => ({ width: page.width, height: page.height })), items, lines, byPage };
}

function masked(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\p{N}+/gu, "#").replace(/\s+/g, " ").trim();
}

type Candidate = { line: number; key: string; page: number; at: number };

function candidates(read: Lines) {
  const found: Candidate[] = [];
  read.byPage.forEach((indexes, page) => {
    const height = read.pages[page].height || 1;
    const sorted = [...indexes].sort((left, right) => read.lines[left].top - read.lines[right].top);
    const top = sorted.filter((index) => read.lines[index].top < height * zoneShare).slice(0, zoneLines);
    const bottom = sorted.filter((index) => read.lines[index].bottom > height * (1 - zoneShare)).slice(-zoneLines);
    for (const [zone, chosen] of [["top", top], ["bottom", bottom]] as const) {
      for (const index of chosen) {
        const line = read.lines[index];
        const at = (zone === "top" ? line.top : line.bottom) / height;
        found.push({ line: index, key: `${zone}\u0000${masked(line.text)}`, page, at });
      }
    }
  });
  return found;
}

function isPageNumber(key: string) {
  return pageNumber.test(key.slice(key.indexOf("\u0000") + 1));
}

function repeated(read: Lines, found: Candidate[]) {
  const withText = read.byPage.filter((indexes) => indexes.length > 0).length;
  const everywhere = new Map<string, number>();
  for (const line of read.lines) {
    const key = masked(line.text);
    everywhere.set(key, (everywhere.get(key) ?? 0) + 1);
  }
  const groups = new Map<string, Candidate[]>();
  for (const candidate of found) {
    const group = groups.get(candidate.key) ?? [];
    group.push(candidate);
    groups.set(candidate.key, group);
  }
  const keys = new Set<string>();
  const counters = new Set<string>();
  const numbers = new Map<string, number>();
  for (const [key, group] of groups) {
    const positions = group.map((candidate) => candidate.at).sort((left, right) => left - right);
    const middle = positions[Math.floor(positions.length / 2)];
    const steady = group.filter((candidate) => Math.abs(candidate.at - middle) <= 0.03);
    const pages = new Set(steady.map((candidate) => candidate.page)).size;
    if (pages < 2 || pages < withText * 0.5) continue;
    if (isPageNumber(key)) {
      numbers.set(key, middle);
      continue;
    }
    const total = everywhere.get(key.slice(key.indexOf("\u0000") + 1)) ?? 0;
    if (total > steady.length * 1.5) continue;
    keys.add(key);
    if (new Set(steady.map((candidate) => read.lines[candidate.line].text.replace(/\s+/g, " ").trim())).size > 1) counters.add(key);
  }
  return { keys, counters, numbers };
}

function findTemplates(...documents: Lines[]): Templates {
  const keys = new Set<string>();
  const counters = new Set<string>();
  const numbers = new Map<string, number[]>();
  for (const read of documents) {
    const found = repeated(read, candidates(read));
    found.keys.forEach((key) => keys.add(key));
    found.counters.forEach((key) => counters.add(key));
    found.numbers.forEach((at, key) => numbers.set(key, [...(numbers.get(key) ?? []), at]));
  }
  return { keys, counters, numbers };
}

function hyphenJoin(line: Line, next: Line | undefined): "drop" | "keep" | "soft" | null {
  if (!next || next.page < line.page) return null;
  const text = line.text.trimEnd();
  const following = next.text.trimStart();
  const first = following.codePointAt(0);
  if (first === undefined || !/\p{L}/u.test(String.fromCodePoint(first))) return null;
  const last = text.at(-1) ?? "";
  if (line.soft && /\p{L}/u.test(last)) return "soft";
  if (!hyphens.includes(last) || text.length < 2 || !/\p{L}/u.test(text.at(-2) ?? "")) return null;
  return /\p{Ll}/u.test(String.fromCodePoint(first)) ? "drop" : "keep";
}

function clip(piece: Piece, from: number, to: number, shift: number): Piece | null {
  const start = Math.max(piece.start, from);
  const end = Math.min(piece.end, to);
  if (end <= start) return null;
  return {
    start: start + shift,
    end: end + shift,
    item: piece.item,
    raw: piece.raw + (start - piece.start),
    map: piece.map ? piece.map.subarray((start - piece.start) * 2, (end - piece.start) * 2) : null,
  };
}

function keyOf(token: string) {
  let key = token.replace(/[‘’‚‛′`´ʼ]/g, "'").replace(/[“”„‟″«»]/g, '"').replace(/[\u2010\u2011\u2012]/g, "-");
  if (key.length > 2) key = key.replace(/(?<=[\p{L}\p{M}])-(?=\p{L})/gu, "");
  return key;
}

function makeStream(lines: Line[], hyphenate: boolean, counted: (line: Line) => boolean): Stream {
  const parts: string[] = [];
  const pieces: Piece[] = [];
  const spans: { start: number; end: number; counter: boolean }[] = [];
  let length = 0;
  let glued = false;
  lines.forEach((line, index) => {
    const lead = line.text.length - line.text.trimStart().length;
    let end = line.text.trimEnd().length;
    const join = hyphenate ? hyphenJoin(line, lines[index + 1]) : null;
    if (join === "drop") end -= 1;
    if (length > 0 && !glued) {
      parts.push(" ");
      length += 1;
    }
    const shift = length - lead;
    for (const piece of line.pieces) {
      const clipped = clip(piece, lead, end, shift);
      if (clipped) pieces.push(clipped);
    }
    parts.push(line.text.slice(lead, end));
    spans.push({ start: length, end: length + end - lead, counter: counted(line) });
    length += end - lead;
    glued = join !== null;
  });
  const text = parts.join("");
  const starts: number[] = [];
  const ends: number[] = [];
  const keys: string[] = [];
  let span = 0;
  for (const match of text.matchAll(tokenPattern)) {
    const start = match.index;
    while (span < spans.length - 1 && spans[span].end <= start) span++;
    starts.push(start);
    ends.push(start + match[0].length);
    keys.push(spans[span]?.counter && /^\p{N}/u.test(match[0]) ? "#" : keyOf(match[0]));
  }
  return { text, pieces, starts: Int32Array.from(starts), ends: Int32Array.from(ends), keys };
}

function buildLayout(read: Lines, templates: Templates): Layout {
  const furnitureKind = new Map<number, string | null>();
  for (const candidate of candidates(read)) {
    if (isPageNumber(candidate.key)) {
      if (templates.numbers.get(candidate.key)?.some((at) => Math.abs(at - candidate.at) <= 0.05)) furnitureKind.set(candidate.line, null);
    } else if (templates.keys.has(candidate.key)) furnitureKind.set(candidate.line, candidate.key);
  }
  const body: Line[] = [];
  const firsts = new Map<string, Line>();
  const keyOfLine = new Map<Line, string>();
  read.lines.forEach((line, index) => {
    if (!furnitureKind.has(index)) {
      body.push(line);
      return;
    }
    const key = furnitureKind.get(index);
    if (key && !firsts.has(key)) {
      firsts.set(key, line);
      keyOfLine.set(line, key);
    }
  });
  const furnitureLines = [...firsts.values()].sort((left, right) => left.page - right.page || left.top - right.top);
  const bodyStream = makeStream(body, true, () => false);
  const furniture = makeStream(furnitureLines, false, (line) => templates.counters.has(keyOfLine.get(line) ?? ""));
  const filled = new Uint8Array(read.pages.length);
  let words = 0;
  for (let token = 0; token < bodyStream.keys.length; token++) {
    const piece = pieceAt(bodyStream, bodyStream.starts[token]);
    if (piece) filled[read.items[piece.item].page] = 1;
    if (wordLike.test(bodyStream.keys[token])) words++;
  }
  const textless = [...filled.keys()].filter((page) => filled[page] === 0);
  return { pages: read.pages, items: read.items, body: bodyStream, furniture, textless, words, repeated: furnitureKind.size > 0 };
}

export function layoutPair(left: SourcePage[], right: SourcePage[]) {
  const a = readLines(left);
  const b = readLines(right);
  const templates = findTemplates(a, b);
  return [buildLayout(a, templates), buildLayout(b, templates)] as const;
}

function pieceAt(stream: Stream, offset: number) {
  let low = 0;
  let high = stream.pieces.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const piece = stream.pieces[middle];
    if (piece.end <= offset) low = middle + 1;
    else if (piece.start > offset) high = middle - 1;
    else return piece;
  }
  return null;
}

function firstPieceFrom(stream: Stream, offset: number) {
  let low = 0;
  let high = stream.pieces.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (stream.pieces[middle].end <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

function isWord(stream: Stream, token: number) {
  return wordLike.test(stream.keys[token]);
}

export function countWords(stream: Stream, from: number, to: number) {
  let words = 0;
  for (let token = from; token < to; token++) if (isWord(stream, token)) words++;
  return words;
}

export function textOf(stream: Stream, from: number, to: number) {
  if (to <= from) return "";
  return stream.text.slice(stream.starts[from], stream.ends[to - 1]).replace(/\s+/g, " ");
}

const fallbackWidths: Record<string, number> = {
  narrow: 0.28,
  slim: 0.36,
  wide: 0.86,
  upper: 0.68,
  digit: 0.55,
  other: 0.52,
};

export const estimateWidth: Measure = (char) => {
  if (/[ilj.,:;!|'`´]/.test(char)) return fallbackWidths.narrow;
  if (/[ftrI()[\]{}\-\s]/.test(char)) return fallbackWidths.slim;
  if (/[mwMW@%]/.test(char)) return fallbackWidths.wide;
  if (/\p{Lu}/u.test(char)) return fallbackWidths.upper;
  if (/\p{N}/u.test(char)) return fallbackWidths.digit;
  return fallbackWidths.other;
};

type Prefixes = Map<number, Float64Array>;

function prefixOf(items: Item[], index: number, measure: Measure, cache: Prefixes) {
  let prefix = cache.get(index);
  if (prefix) return prefix;
  const text = items[index].text;
  prefix = new Float64Array(text.length + 1);
  for (let offset = 0; offset < text.length; offset++) {
    const width = measure(text[offset], items[index].family);
    prefix[offset + 1] = prefix[offset] + (Number.isFinite(width) && width > 0 ? width : 0);
  }
  cache.set(index, prefix);
  return prefix;
}

type Rect = { page: number; left: number; top: number; right: number; bottom: number };

function rectOf(layout: Layout, index: number, from: number, to: number, measure: Measure, cache: Prefixes): Rect {
  const item = layout.items[index];
  const prefix = prefixOf(layout.items, index, measure, cache);
  const total = prefix[prefix.length - 1];
  const length = item.text.length || 1;
  const start = total > 0 ? prefix[from] / total : from / length;
  const end = total > 0 ? prefix[to] / total : to / length;
  const bounds = itemBounds(item, item.width * start, item.width * end);
  return { page: item.page, ...bounds };
}

function rawRange(piece: Piece, from: number, to: number) {
  if (!piece.map) return [piece.raw + from - piece.start, piece.raw + to - piece.start] as const;
  return [piece.map[(from - piece.start) * 2], piece.map[(to - 1 - piece.start) * 2 + 1]] as const;
}

function rectsOf(layout: Layout, stream: Stream, from: number, to: number, measure: Measure, cache: Prefixes) {
  const rects: Rect[] = [];
  if (to <= from) return rects;
  const start = stream.starts[from];
  const end = stream.ends[to - 1];
  for (let index = firstPieceFrom(stream, start); index < stream.pieces.length; index++) {
    const piece = stream.pieces[index];
    if (piece.start >= end) break;
    const [rawFrom, rawTo] = rawRange(piece, Math.max(start, piece.start), Math.min(end, piece.end));
    if (rawTo > rawFrom) rects.push(rectOf(layout, piece.item, rawFrom, rawTo, measure, cache));
  }
  return rects;
}

function mergeRects(rects: Rect[]) {
  const merged: Rect[] = [];
  for (const rect of rects) {
    const last = merged.at(-1);
    if (last && last.page === rect.page) {
      const height = Math.min(last.bottom - last.top, rect.bottom - rect.top);
      const overlap = Math.min(last.bottom, rect.bottom) - Math.max(last.top, rect.top);
      const gap = rect.left - last.right;
      if (overlap > height * 0.5 && gap < height * 1.2 && rect.right > last.left - height * 0.5) {
        last.left = Math.min(last.left, rect.left);
        last.right = Math.max(last.right, rect.right);
        last.top = Math.min(last.top, rect.top);
        last.bottom = Math.max(last.bottom, rect.bottom);
        continue;
      }
    }
    merged.push({ ...rect });
  }
  return merged;
}

function toBox(layout: Layout, rect: Rect): Box {
  const { width, height } = layout.pages[rect.page];
  return {
    page: rect.page,
    x: rect.left / width,
    y: rect.top / height,
    w: (rect.right - rect.left) / width,
    h: (rect.bottom - rect.top) / height,
  };
}

export type Geometry = {
  boxes: (stream: Stream, from: number, to: number) => Box[];
  caret: (stream: Stream, at: number) => Box[];
  place: (stream: Stream, token: number) => number;
};

export function geometry(layout: Layout, measure: Measure): Geometry {
  const cache: Prefixes = new Map();
  return {
    boxes(stream, from, to) {
      return mergeRects(rectsOf(layout, stream, from, to, measure, cache)).map((rect) => toBox(layout, rect));
    },
    caret(stream, at) {
      const count = stream.keys.length;
      if (count === 0) return [];
      const after = at > 0;
      const token = after ? Math.min(at, count) - 1 : 0;
      const rect = mergeRects(rectsOf(layout, stream, token, token + 1, measure, cache)).at(after ? -1 : 0);
      if (!rect) return [];
      const x = after ? rect.right : rect.left;
      return [toBox(layout, { ...rect, left: x, right: x })];
    },
    place(stream, token) {
      const piece = pieceAt(stream, stream.starts[token]);
      if (!piece) return 0;
      const item = layout.items[piece.item];
      const middle = item.y - item.cos * (item.ascent - 0.5) * item.size;
      return item.page + Math.min(0.999, Math.max(0, middle / (layout.pages[item.page].height || 1)));
    },
  };
}
