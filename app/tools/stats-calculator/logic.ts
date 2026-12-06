export type DescriptiveStats = {
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  q1: number;
  q3: number;
  iqr: number;
  max: number;
  varianceSample: number;
  stdSample: number;
  stdPopulation: number;
  bins: Array<{ start: number; end: number; count: number }>;
};

export type RegressionResult = {
  count: number;
  slope: number;
  intercept: number;
  r: number;
  r2: number;
  points: Array<{ x: number; y: number }>;
};

export function parseNumberSeries(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

export function parsePairs(text: string): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (parts.length < 2) continue;
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
  }
  return out;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const min = sorted[0];
  const max = sorted[n - 1];

  // Mode(s)
  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of sorted) {
    const next = (freq.get(v) ?? 0) + 1;
    freq.set(v, next);
    if (next > maxFreq) maxFreq = next;
  }
  const modes = maxFreq > 1 ? [...freq.entries()].filter(([, c]) => c === maxFreq).map(([v]) => v) : [];

  const sumSq = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const varianceSample = n > 1 ? sumSq / (n - 1) : 0;
  const stdSample = Math.sqrt(varianceSample);
  const stdPopulation = Math.sqrt(sumSq / n);

  // Sturges histogram bins
  const binCount = Math.max(4, Math.min(12, Math.ceil(Math.log2(n) + 1)));
  const span = Math.max(1e-9, max - min);
  const width = span / binCount;
  const bins = Array.from({ length: binCount }, (_, i) => ({
    start: min + i * width,
    end: min + (i + 1) * width,
    count: 0,
  }));
  for (const v of sorted) {
    const idx = Math.min(binCount - 1, Math.floor((v - min) / width));
    bins[idx].count += 1;
  }

  return {
    count: n,
    sum,
    mean,
    median,
    modes,
    min,
    q1,
    q3,
    iqr,
    max,
    varianceSample,
    stdSample,
    stdPopulation,
    bins,
  };
}

export function computeLinearRegression(points: Array<{ x: number; y: number }>): RegressionResult | null {
  const n = points.length;
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r = syy > 0 ? sxy / Math.sqrt(sxx * syy) : 1;
  return { count: n, slope, intercept, r, r2: r * r, points };
}
