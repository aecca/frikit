import { niceScale } from "~/lib/chart";
import { parseNumberList, parseNumberRows } from "~/lib/numbers";
import { studentCritical, studentTwoTailed } from "./distribution";

export type Point = { x: number; y: number };

export type Bin = { start: number; end: number; count: number };

export type DescriptiveStats = {
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  varianceSample: number | null;
  variancePopulation: number;
  stdSample: number | null;
  stdPopulation: number;
  standardError: number | null;
  skewness: number | null;
  kurtosis: number | null;
  bins: Bin[];
};

export type Coefficient = {
  value: number;
  standardError: number | null;
  t: number | null;
  p: number | null;
  low: number | null;
  high: number | null;
};

export type Residual = Point & { predicted: number; residual: number };

export type Regression = {
  count: number;
  slope: Coefficient;
  intercept: Coefficient;
  r: number | null;
  r2: number | null;
  adjustedR2: number | null;
  standardError: number | null;
  f: number | null;
  exact: boolean;
  flatY: boolean;
  residuals: Residual[];
};

export type RegressionProblem = "count" | "flatX";

export function readSeries(text: string, locale: string) {
  return parseNumberList(text, locale);
}

export function readPairs(text: string, locale: string) {
  const points: Point[] = [];
  const skipped: number[] = [];
  for (const row of parseNumberRows(text, locale, { columns: 2 })) {
    const [x, y] = row.cells.map((cell) => cell.value);
    if (row.cells.length === 2 && x !== null && y !== null && x !== undefined && y !== undefined) points.push({ x, y });
    else skipped.push(row.line);
  }
  return { points, skipped };
}

function quantile(sorted: number[], q: number) {
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

function histogram(sorted: number[]): Bin[] {
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  if (min === max) return [{ start: min, end: max, count: n }];
  const { ticks } = niceScale(min, max, Math.max(4, Math.min(12, Math.ceil(Math.log2(n) + 1))));
  const step = ticks[1] - ticks[0];
  const bins = ticks.slice(0, -1).map((start, i) => ({ start, end: ticks[i + 1], count: 0 }));
  for (const value of sorted) bins[Math.min(bins.length - 1, Math.floor((value - ticks[0]) / step + 1e-9))].count += 1;
  return bins;
}

export function summarize(values: number[]): DescriptiveStats | null {
  const n = values.length;
  if (n === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((total, value) => total + value, 0);
  const min = sorted[0];
  const max = sorted[n - 1];
  const constant = min === max;
  const mean = constant ? min : sum / n;
  const deviations = sorted.map((value) => value - mean);
  const squares = constant ? 0 : deviations.reduce((total, d) => total + d * d, 0);
  const varianceSample = n > 1 ? squares / (n - 1) : null;
  const stdSample = varianceSample === null ? null : Math.sqrt(varianceSample);
  const spread = !constant && stdSample !== null && stdSample > 0;
  const moment = (power: number) => deviations.reduce((total, d) => total + (d / (stdSample ?? 1)) ** power, 0);

  const frequency = new Map<number, number>();
  for (const value of sorted) frequency.set(value, (frequency.get(value) ?? 0) + 1);
  const top = Math.max(...frequency.values());
  const modes = top > 1 && frequency.size > 1 ? [...frequency].filter(([, count]) => count === top).map(([value]) => value) : constant && n > 1 ? [min] : [];

  return {
    count: n,
    sum,
    mean,
    median: quantile(sorted, 0.5),
    modes,
    min,
    max,
    range: max - min,
    q1: quantile(sorted, 0.25),
    q3: quantile(sorted, 0.75),
    varianceSample,
    variancePopulation: squares / n,
    stdSample,
    stdPopulation: Math.sqrt(squares / n),
    standardError: stdSample === null ? null : stdSample / Math.sqrt(n),
    skewness: spread && n > 2 ? (n / ((n - 1) * (n - 2))) * moment(3) : null,
    kurtosis:
      spread && n > 3
        ? ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * moment(4) - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3))
        : null,
    bins: histogram(sorted),
  };
}

function coefficient(value: number, standardError: number | null, degrees: number): Coefficient {
  if (standardError === null || standardError === 0) return { value, standardError, t: null, p: null, low: null, high: null };
  const t = value / standardError;
  const margin = studentCritical(0.05, degrees) * standardError;
  return { value, standardError, t, p: studentTwoTailed(t, degrees), low: value - margin, high: value + margin };
}

export function regress(points: Point[]): Regression | RegressionProblem {
  const n = points.length;
  if (n < 2) return "count";
  const meanX = points.reduce((total, p) => total + p.x, 0) / n;
  const meanY = points.reduce((total, p) => total + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - meanX) ** 2;
    syy += (p.y - meanY) ** 2;
    sxy += (p.x - meanX) * (p.y - meanY);
  }
  if (sxx === 0) return "flatX";
  const flatY = points.every((p) => p.y === points[0].y);
  const slope = flatY ? 0 : sxy / sxx;
  const intercept = flatY ? points[0].y : meanY - slope * meanX;
  const residuals = points.map((p) => {
    const predicted = intercept + slope * p.x;
    return { ...p, predicted, residual: p.y - predicted };
  });
  const sse = residuals.reduce((total, r) => total + r.residual ** 2, 0);
  const exact = flatY || sse <= syy * 1e-24;
  const degrees = n - 2;
  const standardError = degrees > 0 ? (exact ? 0 : Math.sqrt(sse / degrees)) : null;
  const slopeError = standardError === null ? null : standardError / Math.sqrt(sxx);
  const interceptError = standardError === null ? null : standardError * Math.sqrt(1 / n + meanX ** 2 / sxx);
  const r = flatY ? null : Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const r2 = r === null ? null : exact ? 1 : 1 - sse / syy;
  const slopeCoefficient = coefficient(slope, slopeError, degrees);
  return {
    count: n,
    slope: slopeCoefficient,
    intercept: coefficient(intercept, interceptError, degrees),
    r,
    r2,
    adjustedR2: r2 === null || degrees < 1 ? null : 1 - ((1 - r2) * (n - 1)) / degrees,
    standardError,
    f: slopeCoefficient.t === null ? null : slopeCoefficient.t ** 2,
    exact,
    flatY,
    residuals,
  };
}
