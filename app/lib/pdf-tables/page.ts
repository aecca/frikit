import type { LayoutBox, LayoutPage } from "~/lib/mupdf/layout";

export type Word = { text: string; x0: number; x1: number; top: number; bottom: number; base: number; size: number; bold: boolean; mono: boolean };

export type Chunk = { words: Word[]; x0: number; x1: number };

export type Line = { words: Word[]; chunks: Chunk[]; x0: number; x1: number; top: number; bottom: number; base: number; size: number; bold: boolean };

export type Segment = { at: number; from: number; to: number };

export type Page = {
  index: number;
  width: number;
  height: number;
  lines: Line[];
  horizontal: Segment[];
  vertical: Segment[];
  textless: boolean;
  scanned: boolean;
};

function wordOf(word: LayoutPage["words"][number]): Word {
  return {
    text: word.text,
    x0: word.box[0],
    x1: word.box[2],
    top: word.box[1],
    bottom: word.box[3],
    base: word.base,
    size: word.size,
    bold: word.bold,
    mono: word.mono,
  };
}

function duplicate(word: Word, other: Word) {
  return word.text === other.text && Math.abs(word.x0 - other.x0) < word.size * 0.3 && Math.abs(word.base - other.base) < word.size * 0.3;
}

function chunkGap(word: Word) {
  return word.size * (word.mono ? 0.9 : 0.6);
}

function chunksOf(words: Word[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const word of words) {
    const last = chunks.at(-1);
    if (last && word.x0 - last.x1 <= Math.max(chunkGap(word), chunkGap(last.words.at(-1) ?? word))) {
      last.words.push(word);
      last.x1 = Math.max(last.x1, word.x1);
    } else {
      chunks.push({ words: [word], x0: word.x0, x1: word.x1 });
    }
  }
  return chunks;
}

function lineOf(words: Word[]): Line {
  const sorted = [...words].sort((a, b) => a.x0 - b.x0);
  const sizes = sorted.map((word) => word.size).sort((a, b) => a - b);
  return {
    words: sorted,
    chunks: chunksOf(sorted),
    x0: Math.min(...sorted.map((word) => word.x0)),
    x1: Math.max(...sorted.map((word) => word.x1)),
    top: Math.min(...sorted.map((word) => word.top)),
    bottom: Math.max(...sorted.map((word) => word.bottom)),
    base: sorted.reduce((sum, word) => sum + word.base, 0) / sorted.length,
    size: sizes[Math.floor(sizes.length / 2)],
    bold: sorted.every((word) => word.bold),
  };
}

function linesOf(words: Word[]): Line[] {
  const sorted = [...words].sort((a, b) => a.base - b.base || a.x0 - b.x0);
  const groups: Word[][] = [];
  for (const word of sorted) {
    let home: Word[] | undefined;
    for (let index = groups.length - 1; index >= Math.max(0, groups.length - 3); index -= 1) {
      const group = groups[index];
      const base = group.reduce((sum, other) => sum + other.base, 0) / group.length;
      const size = Math.min(word.size, ...group.map((other) => other.size));
      if (Math.abs(word.base - base) > size * 0.35) continue;
      if (group.some((other) => duplicate(word, other))) {
        home = group;
        word.text = "";
        break;
      }
      if (group.some((other) => Math.min(word.x1, other.x1) - Math.max(word.x0, other.x0) > Math.min(word.x1 - word.x0, other.x1 - other.x0) * 0.5)) continue;
      home = group;
      break;
    }
    if (!word.text) continue;
    if (home) home.push(word);
    else groups.push([word]);
  }
  return groups.map(lineOf).sort((a, b) => a.base - b.base);
}

function merged(segments: Segment[], tolerance: number) {
  const sorted = [...segments].sort((a, b) => a.at - b.at || a.from - b.from);
  const result: Segment[] = [];
  for (const segment of sorted) {
    const same = result.find((other) => Math.abs(other.at - segment.at) <= tolerance && segment.from <= other.to + 2 && segment.to >= other.from - 2);
    if (same) {
      same.from = Math.min(same.from, segment.from);
      same.to = Math.max(same.to, segment.to);
    } else {
      result.push({ ...segment });
    }
  }
  return result;
}

function rulesOf(boxes: LayoutBox[]) {
  const horizontal: Segment[] = [];
  const vertical: Segment[] = [];
  for (const [x0, y0, x1, y1] of boxes) {
    const width = x1 - x0;
    const height = y1 - y0;
    if (width >= height && width > 2) horizontal.push({ at: (y0 + y1) / 2, from: x0, to: x1 });
    else if (height > width && height > 2) vertical.push({ at: (x0 + x1) / 2, from: y0, to: y1 });
  }
  return { horizontal: merged(merged(horizontal, 1), 1), vertical: merged(merged(vertical, 1), 1) };
}

export function pageOf(layout: LayoutPage, index: number): Page {
  const words = layout.words.filter((word) => word.text.trim()).map(wordOf);
  const textless = words.length === 0;
  return {
    index,
    width: layout.width,
    height: layout.height,
    lines: linesOf(words),
    ...rulesOf(layout.rules),
    textless,
    scanned: textless && layout.images >= 0.3,
  };
}

export function lineText(line: Line) {
  return line.words.map((word) => word.text).join(" ");
}
