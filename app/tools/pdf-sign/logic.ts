import { degrees } from "pdf-lib";
import type { Box, Point, Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";
import { recordOf } from "~/lib/stored";

export type Placement = { x: number; y: number; width: number };
export type SignedSpot = { page: number; spot: Placement };
export type Ink = { pixels: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

export const smallestWidth = 0.08;
const startWidth = 0.3;
const sideMargin = 0.08;
const bottomMargin = 0.1;
const lowestContrast = 40;
const busiestInk = 0.35;

export function heightRatio(signature: Size, page: Size) {
  return (signature.height / signature.width) * (page.width / page.height);
}

export function fitPlacement(placement: Placement, signature: Size, page: Size): Placement {
  const ratio = heightRatio(signature, page);
  const width = clamp(placement.width, Math.min(smallestWidth, 1 / ratio), Math.min(1, 1 / ratio));
  return { width, x: clamp(placement.x, 0, 1 - width), y: clamp(placement.y, 0, 1 - width * ratio) };
}

export function startPlacement(signature: Size, page: Size): Placement {
  const height = startWidth * heightRatio(signature, page);
  return fitPlacement({ width: startWidth, x: 1 - sideMargin - startWidth, y: 1 - bottomMargin - height }, signature, page);
}

export function resizePlacement(placement: Placement, width: number, signature: Size, page: Size) {
  return fitPlacement({ ...placement, width }, signature, page);
}

export function placeAt(center: Point, width: number, signature: Size, page: Size): Placement {
  const height = width * heightRatio(signature, page);
  return fitPlacement({ width, x: center.x - width / 2, y: center.y - height / 2 }, signature, page);
}

function overlaps(a: Placement, b: Placement, ratio: number) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.width * ratio && b.y < a.y + a.width * ratio;
}

export function freePlacement(taken: readonly Placement[], signature: Size, page: Size): Placement {
  const ratio = heightRatio(signature, page);
  let spot = startPlacement(signature, page);
  for (let tries = 0; tries < 8 && taken.some((other) => overlaps(other, spot, ratio)); tries += 1) {
    spot = fitPlacement({ ...spot, y: spot.y - spot.width * ratio * 1.25 }, signature, page);
  }
  return spot;
}

export function toUserSpace(box: Box, turn: number, point: Point): Point {
  if (turn === 90) return { x: box.x + box.width - point.y, y: box.y + point.x };
  if (turn === 180) return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
  if (turn === 270) return { x: box.x + point.y, y: box.y + box.height - point.x };
  return { x: box.x + point.x, y: box.y + point.y };
}

export async function signPdf(source: Uint8Array, placements: readonly SignedSpot[], png: Uint8Array) {
  const document = await loadPdf(source);
  const image = await document.embedPng(png);
  const pages = document.getPages();
  for (const { page: index, spot } of placements) {
    const page = pages[index];
    if (!page) continue;
    const { box, angle } = pageFrame(page);
    const turn = normalizeRotation(angle);
    const shown = shownSize(box, turn);
    const width = spot.width * shown.width;
    const height = (width * image.height) / image.width;
    const corner = toUserSpace(box, turn, { x: spot.x * shown.width, y: (1 - spot.y) * shown.height - height });
    page.drawImage(image, { x: corner.x, y: corner.y, width, height, rotate: degrees(turn) });
  }
  return document.save();
}

function otsu(histogram: Uint32Array, total: number) {
  let sum = 0;
  for (let level = 0; level < 256; level += 1) sum += level * histogram[level];
  let below = 0;
  let belowSum = 0;
  let best = 0;
  let threshold = 128;
  for (let level = 0; level < 256; level += 1) {
    below += histogram[level];
    if (below === 0 || below === total) continue;
    belowSum += level * histogram[level];
    const above = total - below;
    const difference = belowSum / below - (sum - belowSum) / above;
    const spread = below * above * difference * difference;
    if (spread > best) {
      best = spread;
      threshold = level + 1;
    }
  }
  return threshold;
}

function clearBorders(alpha: Float32Array, width: number, height: number) {
  const queue = new Int32Array(width * height);
  let end = 0;
  const visit = (index: number) => {
    if (alpha[index] > 0) {
      alpha[index] = 0;
      queue[end] = index;
      end += 1;
    }
  };
  for (let x = 0; x < width; x += 1) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  for (let start = 0; start < end; start += 1) {
    const index = queue[start];
    const x = index % width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index < width * (height - 1)) visit(index + width);
  }
}

function inkSpan(counts: Uint32Array, least: number) {
  let first = 0;
  while (first < counts.length && counts[first] < least) first += 1;
  let last = counts.length - 1;
  while (last > first && counts[last] < least) last -= 1;
  return first < counts.length ? { first, last } : null;
}

export function inkFromPhoto(pixels: Uint8ClampedArray, width: number, height: number): Ink | null {
  const total = width * height;
  const light = new Uint8Array(total);
  const histogram = new Uint32Array(256);
  for (let index = 0; index < total; index += 1) {
    const at = index * 4;
    const level = Math.round(0.2126 * pixels[at] + 0.7152 * pixels[at + 1] + 0.0722 * pixels[at + 2]);
    light[index] = level;
    histogram[level] += 1;
  }
  const threshold = otsu(histogram, total);
  const alpha = new Float32Array(total);
  let paperCount = 0;
  let paperSum = 0;
  for (let index = 0; index < total; index += 1) {
    if (light[index] < threshold) {
      alpha[index] = 1;
    } else {
      paperCount += 1;
      paperSum += light[index];
    }
  }
  clearBorders(alpha, width, height);
  let inkCount = 0;
  let inkSum = 0;
  for (let index = 0; index < total; index += 1) {
    if (alpha[index] === 0) continue;
    inkCount += 1;
    inkSum += light[index];
  }
  if (inkCount === 0 || paperCount === 0 || inkCount > total * busiestInk) return null;
  const inkLevel = inkSum / inkCount;
  if (paperSum / paperCount - inkLevel < lowestContrast) return null;
  const ramp = Math.max(1, (threshold - inkLevel) * 0.8);
  for (let index = 0; index < total; index += 1) {
    if (alpha[index] > 0) alpha[index] = Math.min(1, (threshold - light[index]) / ramp);
  }
  const rows = new Uint32Array(height);
  const columns = new Uint32Array(width);
  const color = [0, 0, 0];
  let solid = 0;
  for (let index = 0; index < total; index += 1) {
    if (alpha[index] < 0.5) continue;
    rows[Math.floor(index / width)] += 1;
    columns[index % width] += 1;
    if (alpha[index] < 1) continue;
    solid += 1;
    for (let channel = 0; channel < 3; channel += 1) color[channel] += pixels[index * 4 + channel];
  }
  if (solid === 0) return null;
  const across = inkSpan(columns, Math.max(1, Math.round(height * 0.002)));
  const down = inkSpan(rows, Math.max(1, Math.round(width * 0.002)));
  if (!across || !down) return null;
  const margin = Math.round(Math.max(width, height) * 0.01);
  const left = Math.max(0, across.first - margin);
  const top = Math.max(0, down.first - margin);
  const cropWidth = Math.min(width, across.last + margin + 1) - left;
  const cropHeight = Math.min(height, down.last + margin + 1) - top;
  const ink = color.map((sum) => Math.round(sum / solid));
  const output = new Uint8ClampedArray(cropWidth * cropHeight * 4);
  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const source = (top + y) * width + left + x;
      const at = (y * cropWidth + x) * 4;
      output[at] = ink[0];
      output[at + 1] = ink[1];
      output[at + 2] = ink[2];
      output[at + 3] = Math.round(alpha[source] * 255);
    }
  }
  return { pixels: output, width: cropWidth, height: cropHeight };
}

export function smoothPath(points: Point[]) {
  if (points.length === 0) return "";
  const [first] = points;
  if (points.length === 1) return `M${first.x} ${first.y}L${first.x + 0.01} ${first.y}`;
  let path = `M${first.x} ${first.y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const point = points[index];
    const next = points[index + 1];
    path += `Q${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`;
  }
  const last = points[points.length - 1];
  return `${path}L${last.x} ${last.y}`;
}

export type Stroke = Point[];

const strokeColor = "#16181d";
const lineWidth = 0.008;
const exportWidth = 1200;

export function paint(context: CanvasRenderingContext2D, strokes: Stroke[], scale: number, offset: Point = { x: 0, y: 0 }) {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = lineWidth * scale;
  context.strokeStyle = strokeColor;
  for (const stroke of strokes) {
    const points = stroke.map((point) => ({ x: (point.x - offset.x) * scale, y: (point.y - offset.y) * scale }));
    context.stroke(new Path2D(smoothPath(points)));
  }
}

export async function signatureImage(strokes: Stroke[]) {
  const points = strokes.flat();
  const margin = lineWidth;
  const left = Math.min(...points.map((point) => point.x)) - margin;
  const top = Math.min(...points.map((point) => point.y)) - margin;
  const right = Math.max(...points.map((point) => point.x)) + margin;
  const bottom = Math.max(...points.map((point) => point.y)) + margin;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((right - left) * exportWidth));
  canvas.height = Math.max(1, Math.round((bottom - top) * exportWidth));
  const context = canvas.getContext("2d");
  if (!context) return null;
  paint(context, strokes, exportWidth, { x: left, y: top });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob && { blob, width: canvas.width, height: canvas.height };
}

export const photoSide = 1600;

export type KeptSignature = { kind: "draw"; strokes: Stroke[] } | { kind: "photo"; image: string; width: number; height: number };

const keptReach = 10;
const keptPoints = 50_000;
const keptImage = 3_000_000;

function keptPoint(raw: unknown): Point | null {
  const { x, y } = recordOf(raw);
  return typeof x === "number" && typeof y === "number" && Math.abs(x) <= keptReach && Math.abs(y) <= keptReach ? { x, y } : null;
}

function keptStrokes(raw: unknown) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const strokes: Stroke[] = [];
  for (const stroke of raw) {
    if (!Array.isArray(stroke) || stroke.length === 0) return null;
    const points = stroke.flatMap((point) => keptPoint(point) ?? []);
    if (points.length !== stroke.length) return null;
    strokes.push(points);
  }
  return strokes.flat().length <= keptPoints ? strokes : null;
}

function keptSide(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= photoSide ? value : null;
}

export function readKeptSignature(raw: unknown): KeptSignature | null {
  const record = recordOf(raw);
  if (record.kind === "draw") {
    const strokes = keptStrokes(record.strokes);
    return strokes && { kind: "draw", strokes };
  }
  const { image } = record;
  const width = keptSide(record.width);
  const height = keptSide(record.height);
  if (record.kind !== "photo" || !width || !height || typeof image !== "string") return null;
  return image.startsWith("data:image/png;base64,") && image.length <= keptImage ? { kind: "photo", image, width, height } : null;
}
