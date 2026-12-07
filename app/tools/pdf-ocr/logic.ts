import { degrees, rgb, StandardFonts } from "pdf-lib";
import { diffTokens } from "~/lib/diff";
import type { OcrBox } from "~/lib/ocr/engine";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";
import { charsetOf, printableText } from "~/lib/pdf-text";

export type Rect = { x: number; y: number; width: number; height: number };
export type TextPiece = { str: string; hasEOL: boolean; transform: number[]; width: number; height: number };
export type Corrected = { boxes: OcrBox[]; unplaced: number };

const ownTextMinimum = 200;
const coveredShare = 0.5;
const diffBudget = 2_000_000;

type Change = { removedFrom: number; removedTo: number; from: number; to: number };
type Placed = { index: number; start: number; end: number };

export function ownText(pieces: readonly Pick<TextPiece, "str" | "hasEOL">[]) {
  return pieces
    .map((piece) => piece.str + (piece.hasEOL ? "\n" : ""))
    .join("")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hasOwnText(text: string) {
  return text.replace(/\s+/g, "").length >= ownTextMinimum;
}

function apply(matrix: readonly number[], x: number, y: number) {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]] as const;
}

function unit(x: number, y: number) {
  const length = Math.hypot(x, y);
  return length > 0 ? ([x / length, y / length] as const) : ([0, 0] as const);
}

export function textRects(pieces: readonly TextPiece[], viewport: { transform: number[]; width: number; height: number }): Rect[] {
  const rects: Rect[] = [];
  for (const piece of pieces) {
    if (!piece.str.trim() || piece.width <= 0 || piece.height <= 0) continue;
    const [a, b, c, d, e, f] = piece.transform;
    const [ux, uy] = unit(a, b);
    const [vx, vy] = unit(c, d);
    const corners = [
      [e, f],
      [e + ux * piece.width, f + uy * piece.width],
      [e + vx * piece.height, f + vy * piece.height],
      [e + ux * piece.width + vx * piece.height, f + uy * piece.width + vy * piece.height],
    ].map(([x, y]) => apply(viewport.transform, x, y));
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    rects.push({
      x: left / viewport.width,
      y: top / viewport.height,
      width: (Math.max(...xs) - left) / viewport.width,
      height: (Math.max(...ys) - top) / viewport.height,
    });
  }
  return rects;
}

function across(box: Rect, rect: Rect) {
  const high = Math.min(box.y + box.height, rect.y + rect.height) - Math.max(box.y, rect.y);
  if (high < Math.min(box.height, rect.height) / 2) return 0;
  return Math.max(0, Math.min(box.x + box.width, rect.x + rect.width) - Math.max(box.x, rect.x));
}

export function uncovered(boxes: readonly OcrBox[], rects: readonly Rect[]) {
  if (rects.length === 0) return [...boxes];
  return boxes.filter((box) => rects.reduce((sum, rect) => sum + across(box, rect), 0) < box.width * coveredShare);
}

function changesOf(original: string, edited: string) {
  const { parts } = diffTokens(original.split(""), edited.split(""), diffBudget);
  const kept = new Int32Array(original.length).fill(-1);
  const before = new Int32Array(original.length + 1);
  const changes: Change[] = [];
  let i = 0;
  let j = 0;
  let open: Change | undefined;
  for (const part of parts) {
    const size = part.text.length;
    if (part.type === "equal") {
      open = undefined;
      for (let step = 0; step < size; step += 1) {
        before[i] = j;
        kept[i] = j;
        i += 1;
        j += 1;
      }
      continue;
    }
    if (!open) {
      open = { removedFrom: i, removedTo: i, from: j, to: j };
      changes.push(open);
    }
    if (part.type === "removed") {
      i += size;
      open.removedTo = i;
    } else {
      j += size;
      open.to = j;
    }
  }
  before[original.length] = j;
  for (const change of changes) before.fill(change.from, change.removedFrom, change.removedTo + 1);
  return { kept, before, changes };
}

function lastStartingBefore(placed: readonly Placed[], at: number) {
  let found: Placed | undefined;
  for (const box of placed) {
    if (box.start >= at) break;
    found = box;
  }
  return found;
}

export function correctBoxes(original: string, edited: string, boxes: readonly OcrBox[]): Corrected {
  if (original === edited) return { boxes: [...boxes], unplaced: 0 };
  const { kept, before, changes } = changesOf(original, edited);
  const placed = boxes
    .flatMap((box, index) => (box.span ? [{ index, start: box.span.start, end: box.span.end }] : []))
    .sort((first, second) => first.start - second.start);
  const owner = new Int32Array(edited.length).fill(-1);
  for (const box of placed) {
    for (let at = box.start; at < box.end; at += 1) if (kept[at] >= 0) owner[kept[at]] = box.index;
  }
  const changeAt = new Map(changes.map((change) => [change.removedTo, change]));
  const after = (at: number) => changeAt.get(at)?.to ?? before[at];
  let unplaced = 0;

  const give = (from: number, to: number, box: Placed | undefined) => {
    if (to <= from) return;
    if (box) owner.fill(box.index, from, to);
    else if (edited.slice(from, to).trim()) unplaced += 1;
  };

  for (const change of changes) {
    if (change.to === change.from) continue;
    const at = change.removedTo;
    const left = lastStartingBefore(placed, at);
    if (left && at < left.end) {
      give(change.from, change.to, left);
      continue;
    }
    const right = placed.find((box) => box.start >= at);
    const leftOpen = left && !edited.slice(before[left.end], change.from).includes("\n") ? left : undefined;
    const rightOpen = right && !edited.slice(change.to, after(right.start)).includes("\n") ? right : undefined;
    const breaks = [...edited.slice(change.from, change.to).matchAll(/\n/g)].map((match) => change.from + match.index);
    if (breaks.length === 0) {
      give(change.from, change.to, rightOpen && rightOpen.start === at ? rightOpen : (leftOpen ?? rightOpen));
      continue;
    }
    give(change.from, breaks[0], leftOpen);
    for (let index = 0; index + 1 < breaks.length; index += 1) give(breaks[index] + 1, breaks[index + 1], undefined);
    give(breaks[breaks.length - 1] + 1, change.to, rightOpen);
  }

  const texts = boxes.map(() => "");
  const ends = new Int32Array(boxes.length).fill(-1);
  for (let at = 0; at < edited.length; at += 1) {
    const index = owner[at];
    if (index < 0) continue;
    texts[index] += edited[at];
    ends[index] = at;
  }
  const letter = (at: number) => /\p{L}/u.test(edited[at] ?? "");
  const corrected = boxes.map((box, index) => {
    if (!box.span) return box;
    const split = box.span.hyphen && letter(ends[index]) && letter(ends[index] + 1);
    const text = texts[index].replace(/\s+/g, " ").trim() + (split ? "-" : "");
    return text === box.text ? box : { ...box, text };
  });
  return { boxes: corrected, unplaced };
}

function visualToPdf(u: number, v: number, box: { x: number; y: number; width: number; height: number }, angle: number) {
  const norm = normalizeRotation(angle);
  if (norm === 90) return { x: box.x + v * box.width, y: box.y + u * box.height };
  if (norm === 180) return { x: box.x + (1 - u) * box.width, y: box.y + v * box.height };
  if (norm === 270) return { x: box.x + (1 - v) * box.width, y: box.y + (1 - u) * box.height };
  return { x: box.x + u * box.width, y: box.y + (1 - v) * box.height };
}

export async function embedOcrTextLayer(baseBytes: Uint8Array, pagesBoxes: readonly (readonly OcrBox[] | undefined)[]): Promise<Uint8Array> {
  const doc = await loadPdf(baseBytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const charset = charsetOf(font);
  const pages = doc.getPages();

  for (let i = 0; i < pages.length; i += 1) {
    const boxes = pagesBoxes[i];
    if (!boxes || boxes.length === 0) continue;
    const page = pages[i];
    const { box, angle } = pageFrame(page);
    const normAngle = normalizeRotation(angle);
    const visual = shownSize(box, normAngle);

    for (const item of boxes) {
      const text = printableText(item.text, charset).replace(/\s+/g, " ").trim();
      if (!text) continue;
      const boxHeightPt = Math.max(6, item.height * visual.height);
      const boxWidthPt = Math.max(8, item.width * visual.width);
      let fontSize = Math.min(48, Math.max(6, boxHeightPt * 0.82));
      const measured = font.widthOfTextAtSize(text, fontSize);
      if (measured > boxWidthPt * 1.05 && measured > 0) {
        fontSize = Math.max(5, fontSize * (boxWidthPt / measured));
      }
      const baselineV = Math.min(0.99, item.y + item.height * 0.85);
      const pt = visualToPdf(item.x, baselineV, box, normAngle);
      page.drawText(text, {
        x: pt.x,
        y: pt.y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
        rotate: degrees(normAngle),
      });
    }
  }

  return doc.save();
}

export function joinOcrPages(texts: string[], pageLabel: (index: number) => string) {
  return texts
    .map((text, index) => (texts.length > 1 ? `--- ${pageLabel(index + 1)} ---\n${text}` : text))
    .join("\n\n")
    .trim();
}
