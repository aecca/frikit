import { encodeCanvas } from "~/lib/image";
import { seededRandomInt } from "~/lib/random";

export type Color = { r: number; g: number; b: number; hex: string; rgb: string; hsl: string };
export type Swatch = Color & { share: number };
export type ColorSample = { total: number; exact: boolean; colors: Float64Array; weights: Float64Array; lab: Float64Array };

type Entry = { r: number; g: number; b: number; weight: number };

const sampleArea = 1_000_000;
const exactLimit = 65_536;
const majorShare = 0.001;
const majorCoverage = 0.97;
const minClusterShare = 0.005;
const maxIterations = 40;
const epsilon = 216 / 24_389;
const kappa = 24_389 / 27;
const whiteX = 0.95047;
const whiteZ = 1.08883;

export function rgbToHex(r: number, g: number, b: number) {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function isLightColor(r: number, g: number, b: number) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 158;
}

export function describeColor(r: number, g: number, b: number): Color {
  return { r, g, b, hex: rgbToHex(r, g, b), rgb: `rgb(${r}, ${g}, ${b})`, hsl: rgbToHsl(r, g, b) };
}

function toLinear(channel: number) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toChannel(linear: number) {
  const c = Math.max(0, Math.min(1, linear));
  const encoded = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(encoded * 255)));
}

function pivot(t: number) {
  return t > epsilon ? Math.cbrt(t) : (kappa * t + 16) / 116;
}

function unpivot(t: number) {
  const cube = t ** 3;
  return cube > epsilon ? cube : (116 * t - 16) / kappa;
}

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const x = pivot((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / whiteX);
  const y = pivot(0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb);
  const z = pivot((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / whiteZ);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function labToRgb(l: number, a: number, b: number): [number, number, number] {
  const fy = (l + 16) / 116;
  const x = unpivot(fy + a / 500) * whiteX;
  const y = l > kappa * epsilon ? fy ** 3 : l / kappa;
  const z = unpivot(fy - b / 200) * whiteZ;
  return [
    toChannel(3.2404542 * x - 1.5371385 * y - 0.4985314 * z),
    toChannel(-0.969266 * x + 1.8760108 * y + 0.041556 * z),
    toChannel(0.0556434 * x - 0.2040259 * y + 1.0572252 * z),
  ];
}

export function sampleSize(width: number, height: number) {
  const scale = Math.min(1, Math.sqrt(sampleArea / Math.max(1, width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

function withLab(total: number, exact: boolean, colors: Float64Array, weights: Float64Array): ColorSample {
  const lab = new Float64Array(colors.length);
  for (let at = 0; at < colors.length; at += 3) lab.set(rgbToLab(colors[at], colors[at + 1], colors[at + 2]), at);
  return { total, exact, colors, weights, lab };
}

export function sampleColors(rgba: Uint8ClampedArray): ColorSample {
  const binCounts = new Uint32Array(32_768);
  const binSums = new Float64Array(32_768 * 3);
  let exact: Map<number, number> | null = new Map();
  let total = 0;
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    if (rgba[at + 3] < 128) continue;
    const r = rgba[at];
    const g = rgba[at + 1];
    const b = rgba[at + 2];
    const bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    binCounts[bin] += 1;
    binSums[bin * 3] += r;
    binSums[bin * 3 + 1] += g;
    binSums[bin * 3 + 2] += b;
    total += 1;
    if (!exact) continue;
    const key = (r << 16) | (g << 8) | b;
    const seen = exact.get(key);
    if (seen !== undefined) exact.set(key, seen + 1);
    else if (exact.size < exactLimit) exact.set(key, 1);
    else exact = null;
  }

  if (exact) {
    const colors = new Float64Array(exact.size * 3);
    const weights = new Float64Array(exact.size);
    let index = 0;
    for (const [key, count] of exact) {
      colors[index * 3] = key >> 16;
      colors[index * 3 + 1] = (key >> 8) & 255;
      colors[index * 3 + 2] = key & 255;
      weights[index] = count;
      index += 1;
    }
    return withLab(total, true, colors, weights);
  }

  let used = 0;
  for (const count of binCounts) if (count > 0) used += 1;
  const colors = new Float64Array(used * 3);
  const weights = new Float64Array(used);
  let index = 0;
  for (let bin = 0; bin < binCounts.length; bin += 1) {
    const count = binCounts[bin];
    if (count === 0) continue;
    colors[index * 3] = binSums[bin * 3] / count;
    colors[index * 3 + 1] = binSums[bin * 3 + 1] / count;
    colors[index * 3 + 2] = binSums[bin * 3 + 2] / count;
    weights[index] = count;
    index += 1;
  }
  return withLab(total, false, colors, weights);
}

function distance(points: Float64Array, at: number, centers: Float64Array, center: number) {
  const dl = points[at * 3] - centers[center * 3];
  const da = points[at * 3 + 1] - centers[center * 3 + 1];
  const db = points[at * 3 + 2] - centers[center * 3 + 2];
  return dl * dl + da * da + db * db;
}

function nearest(points: Float64Array, at: number, centers: Float64Array, count: number) {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let center = 0; center < count; center += 1) {
    const d = distance(points, at, centers, center);
    if (d < bestDistance) {
      bestDistance = d;
      best = center;
    }
  }
  return best;
}

function majorColors(sample: ColorSample, k: number): Entry[] | null {
  const floor = sample.total * majorShare;
  const majors: number[] = [];
  let covered = 0;
  for (let index = 0; index < sample.weights.length; index += 1) {
    if (sample.weights[index] < floor) continue;
    majors.push(index);
    covered += sample.weights[index];
    if (majors.length > k) return null;
  }
  if (majors.length === 0 || covered < sample.total * majorCoverage) return null;

  const centers = new Float64Array(majors.length * 3);
  majors.forEach((index, at) => centers.set(sample.lab.subarray(index * 3, index * 3 + 3), at * 3));
  const totals = majors.map((index) => sample.weights[index]);
  for (let index = 0; index < sample.weights.length; index += 1) {
    if (sample.weights[index] >= floor) continue;
    totals[nearest(sample.lab, index, centers, majors.length)] += sample.weights[index];
  }
  return majors.map((index, at) => ({
    r: sample.colors[index * 3],
    g: sample.colors[index * 3 + 1],
    b: sample.colors[index * 3 + 2],
    weight: totals[at],
  }));
}

function pickWeighted(weights: Float64Array, total: number, random: () => number) {
  let target = random() * total;
  for (let index = 0; index < weights.length; index += 1) {
    target -= weights[index];
    if (target < 0) return index;
  }
  return weights.length - 1;
}

function seedCenters(sample: ColorSample, k: number, random: () => number) {
  const { lab, weights } = sample;
  const size = weights.length;
  const centers = new Float64Array(k * 3);
  const closest = new Float64Array(size);
  const scores = new Float64Array(size);
  const trials = 2 + Math.floor(Math.log(k));
  let weightTotal = 0;
  for (const weight of weights) weightTotal += weight;

  const first = pickWeighted(weights, weightTotal, random);
  centers.set(lab.subarray(first * 3, first * 3 + 3), 0);
  let potential = 0;
  for (let index = 0; index < size; index += 1) {
    closest[index] = distance(lab, index, centers, 0);
    scores[index] = closest[index] * weights[index];
    potential += scores[index];
  }

  let count = 1;
  while (count < k && potential > 0) {
    let bestCandidate = -1;
    let bestPotential = Number.POSITIVE_INFINITY;
    for (let trial = 0; trial < trials; trial += 1) {
      const candidate = pickWeighted(scores, potential, random);
      centers.set(lab.subarray(candidate * 3, candidate * 3 + 3), count * 3);
      let candidatePotential = 0;
      for (let index = 0; index < size; index += 1) {
        candidatePotential += Math.min(closest[index], distance(lab, index, centers, count)) * weights[index];
      }
      if (candidatePotential < bestPotential) {
        bestPotential = candidatePotential;
        bestCandidate = candidate;
      }
    }
    centers.set(lab.subarray(bestCandidate * 3, bestCandidate * 3 + 3), count * 3);
    potential = 0;
    for (let index = 0; index < size; index += 1) {
      closest[index] = Math.min(closest[index], distance(lab, index, centers, count));
      scores[index] = closest[index] * weights[index];
      potential += scores[index];
    }
    count += 1;
  }
  return centers.slice(0, count * 3);
}

function assign(sample: ColorSample, centers: Float64Array, labels: Int32Array) {
  const count = centers.length / 3;
  let changed = false;
  for (let index = 0; index < labels.length; index += 1) {
    const label = nearest(sample.lab, index, centers, count);
    if (label !== labels[index]) {
      labels[index] = label;
      changed = true;
    }
  }
  return changed;
}

function recenter(sample: ColorSample, centers: Float64Array, labels: Int32Array) {
  const count = centers.length / 3;
  const sums = new Float64Array(count * 3);
  const totals = new Float64Array(count);
  for (let index = 0; index < labels.length; index += 1) {
    const label = labels[index];
    const weight = sample.weights[index];
    totals[label] += weight;
    sums[label * 3] += sample.lab[index * 3] * weight;
    sums[label * 3 + 1] += sample.lab[index * 3 + 1] * weight;
    sums[label * 3 + 2] += sample.lab[index * 3 + 2] * weight;
  }
  const next = centers.slice();
  for (let center = 0; center < count; center += 1) {
    if (totals[center] === 0) continue;
    next[center * 3] = sums[center * 3] / totals[center];
    next[center * 3 + 1] = sums[center * 3 + 1] / totals[center];
    next[center * 3 + 2] = sums[center * 3 + 2] / totals[center];
  }
  return { centers: next, totals };
}

function clusterColors(sample: ColorSample, k: number): Entry[] {
  const randomInt = seededRandomInt(20_240_607);
  const random = () => randomInt(2 ** 30) / 2 ** 30;
  const labels = new Int32Array(sample.weights.length).fill(-1);
  let centers = seedCenters(sample, Math.min(k, sample.weights.length), random);
  let totals = new Float64Array(centers.length / 3);

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const changed = assign(sample, centers, labels);
    ({ centers, totals } = recenter(sample, centers, labels));
    if (!changed) break;
  }

  for (;;) {
    const floor = sample.total * minClusterShare;
    const kept: number[] = [];
    totals.forEach((total, center) => {
      if (total >= floor) kept.push(center);
    });
    if (kept.length === totals.length || kept.length === 0) break;
    const remaining = new Float64Array(kept.length * 3);
    kept.forEach((center, at) => remaining.set(centers.subarray(center * 3, center * 3 + 3), at * 3));
    assign(sample, remaining, labels);
    ({ centers, totals } = recenter(sample, remaining, labels));
  }

  const heaviest = new Int32Array(totals.length).fill(-1);
  for (let index = 0; index < labels.length; index += 1) {
    const label = labels[index];
    if (heaviest[label] === -1 || sample.weights[index] > sample.weights[heaviest[label]]) heaviest[label] = index;
  }

  const entries: Entry[] = [];
  for (let center = 0; center < totals.length; center += 1) {
    if (totals[center] === 0) continue;
    const top = heaviest[center];
    if (top !== -1 && sample.weights[top] * 2 >= totals[center]) {
      entries.push({ r: sample.colors[top * 3], g: sample.colors[top * 3 + 1], b: sample.colors[top * 3 + 2], weight: totals[center] });
      continue;
    }
    const [r, g, b] = labToRgb(centers[center * 3], centers[center * 3 + 1], centers[center * 3 + 2]);
    entries.push({ r, g, b, weight: totals[center] });
  }
  return entries;
}

export function extractPalette(sample: ColorSample, count: number): Swatch[] {
  if (sample.total === 0 || sample.weights.length === 0) return [];
  const k = Math.max(1, Math.min(10, Math.round(count)));
  const entries = (sample.exact ? majorColors(sample, k) : null) ?? clusterColors(sample, k);
  const merged = new Map<string, Swatch>();
  for (const entry of entries) {
    const color = describeColor(Math.round(entry.r), Math.round(entry.g), Math.round(entry.b));
    const share = entry.weight / sample.total;
    const seen = merged.get(color.hex);
    if (seen) seen.share += share;
    else merged.set(color.hex, { ...color, share });
  }
  return [...merged.values()].sort((a, b) => b.share - a.share);
}

export function formatShare(share: number, locale: string) {
  return share.toLocaleString(locale, { style: "percent", maximumFractionDigits: share < 0.1 ? 1 : 0 });
}

export function paletteCss(swatches: Swatch[]) {
  return `:root {\n${swatches.map((s, i) => `  --color-${i + 1}: ${s.hex};`).join("\n")}\n}`;
}

export async function renderPaletteCard(swatches: Swatch[]): Promise<Blob> {
  const width = Math.max(800, swatches.length * 160);
  const height = 360;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const colW = width / Math.max(1, swatches.length);
    swatches.forEach((swatch, i) => {
      const x = i * colW;
      ctx.fillStyle = swatch.hex;
      ctx.fillRect(x, 0, colW + 1, height);
      ctx.fillStyle = isLightColor(swatch.r, swatch.g, swatch.b) ? "#111827" : "#F9FAFB";
      ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText(swatch.hex, x + colW / 2, height - 36);
    });
    return await encodeCanvas(canvas, "png");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
