import { useEffect, useEffectEvent, useRef, useState } from "react";
import { decodeBase64, encodeBytes } from "~/lib/base64";
import type { Point } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { recordOf, storedValue } from "~/lib/stored";

export type Stroke = Point[];
export type Ink = { pixels: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };
export type Signature = { blob: Blob; width: number; height: number };
export type PhotoProblem = "unreadable" | "no-ink";
export type Photo = { id: string; signature?: Signature; problem?: PhotoProblem };
export type SignatureMode = "draw" | "photo";
export type KeptSignature = { kind: "draw"; strokes: Stroke[] } | { kind: "photo"; image: string; width: number; height: number };

const lowestContrast = 40;
const busiestInk = 0.35;
const strokeColor = "#16181d";
const lineWidth = 0.008;
const exportWidth = 1200;
const keptReach = 10;
const keptPoints = 50_000;
const keptImage = 3_000_000;

export const photoSide = 1600;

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

export function paintStrokes(context: CanvasRenderingContext2D, strokes: Stroke[], scale: number, offset: Point = { x: 0, y: 0 }) {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = lineWidth * scale;
  context.strokeStyle = strokeColor;
  for (const stroke of strokes) {
    const points = stroke.map((point) => ({ x: (point.x - offset.x) * scale, y: (point.y - offset.y) * scale }));
    context.stroke(new Path2D(smoothPath(points)));
  }
}

export async function signatureImage(strokes: Stroke[]): Promise<Signature | null> {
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
  paintStrokes(context, strokes, exportWidth, { x: left, y: top });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob && { blob, width: canvas.width, height: canvas.height };
}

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

const kept = storedValue<KeptSignature | null>("frikit:pdf-sign", readKeptSignature, null);

export function useKeptSignature() {
  return kept.use();
}

export function forgetKeptSignature() {
  kept.clear();
}

export function strokesBox(strokes: Stroke[]) {
  const points = strokes.flat();
  const margin = lineWidth * 2;
  const left = Math.min(...points.map((point) => point.x)) - margin;
  const top = Math.min(...points.map((point) => point.y)) - margin;
  const width = Math.max(...points.map((point) => point.x)) + margin - left;
  const height = Math.max(...points.map((point) => point.y)) + margin - top;
  return { viewBox: `${left} ${top} ${width} ${height}`, line: lineWidth, color: strokeColor };
}

async function readSignaturePhoto(file: File): Promise<Signature | PhotoProblem> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decodeImage(file);
  } catch {
    return "unreadable";
  }
  const scale = Math.min(1, photoSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const source = document.createElement("canvas");
  source.width = width;
  source.height = height;
  const reader = source.getContext("2d", { willReadFrequently: true });
  if (!reader) {
    bitmap.close();
    return "unreadable";
  }
  reader.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const ink = inkFromPhoto(reader.getImageData(0, 0, width, height).data, width, height);
  if (!ink) return "no-ink";
  const output = document.createElement("canvas");
  output.width = ink.width;
  output.height = ink.height;
  output.getContext("2d")?.putImageData(new ImageData(ink.pixels, ink.width, ink.height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
  return blob ? { blob, width: ink.width, height: ink.height } : "unreadable";
}

async function keptPhoto(signature: Signature): Promise<KeptSignature> {
  const image = encodeBytes(new Uint8Array(await signature.blob.arrayBuffer()), "dataUrl", "image/png");
  return { kind: "photo", image, width: signature.width, height: signature.height };
}

function photoOf(saved: { image: string; width: number; height: number }): Signature | null {
  const decoded = decodeBase64(saved.image);
  return decoded.ok ? { blob: new Blob([decoded.bytes], { type: "image/png" }), width: saved.width, height: saved.height } : null;
}

export function useSignature(onReady?: (signature: Signature) => void) {
  const [mode, setMode] = useState<SignatureMode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawn, setDrawn] = useState<Signature | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const keeping = kept.use() !== null;
  const requested = useRef(strokes);
  const chosen = useRef<string | null>(null);
  const signature = mode === "draw" ? drawn : (photo?.signature ?? null);

  async function showStrokes(next: Stroke[]) {
    setStrokes(next);
    requested.current = next;
    const image = next.length > 0 ? await signatureImage(next) : null;
    if (requested.current !== next) return null;
    setDrawn(image);
    if (image) onReady?.(image);
    return image;
  }

  function showPhoto(id: string, read: Signature) {
    chosen.current = id;
    setPhoto({ id, signature: read });
    onReady?.(read);
  }

  async function keep(which: SignatureMode, ready: Signature, lines: Stroke[]) {
    const value: KeptSignature = which === "draw" ? { kind: "draw", strokes: lines } : await keptPhoto(ready);
    if (readKeptSignature(value)) kept.set(value);
  }

  async function draw(next: Stroke[]) {
    const image = await showStrokes(next);
    if (image && kept.get()) await keep("draw", image, next);
  }

  async function choosePhoto(file: File) {
    const id = crypto.randomUUID();
    chosen.current = id;
    setPhoto({ id });
    const read = await readSignaturePhoto(file);
    if (chosen.current !== id) return;
    if (typeof read === "string") {
      setPhoto({ id, problem: read });
      return;
    }
    showPhoto(id, read);
    if (kept.get()) await keep("photo", read, strokes);
  }

  function switchMode(next: SignatureMode) {
    setMode(next);
    const ready = next === "draw" ? drawn : photo?.signature;
    if (!ready) return;
    onReady?.(ready);
    if (kept.get()) void keep(next, ready, strokes);
  }

  function setKeeping(on: boolean) {
    if (!on) kept.clear();
    else if (signature) void keep(mode, signature, strokes);
  }

  const restore = useEffectEvent(() => {
    const saved = kept.get();
    if (saved?.kind === "draw") void showStrokes(saved.strokes);
    const read = saved?.kind === "photo" ? photoOf(saved) : null;
    if (!read) return;
    setMode("photo");
    showPhoto(crypto.randomUUID(), read);
  });

  useEffect(() => restore(), []);

  return { mode, strokes, photo, signature, keeping, draw, choosePhoto, switchMode, setKeeping };
}

export type SignatureState = ReturnType<typeof useSignature>;
