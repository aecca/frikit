import { evaluateMath, tryEvaluateMath } from "~/lib/math-eval";

export type PlotPoint = { x: number; y: number };
export type PlotSeries = {
  id: string;
  expr: string;
  color: string;
  segments: PlotPoint[][];
  valid: boolean;
};

export function sampleFunction(
  expr: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  angleMode: "rad" | "deg",
  samples = 360,
): { segments: PlotPoint[][]; valid: boolean } {
  const trimmed = expr.trim();
  if (!trimmed) return { segments: [], valid: true };
  // Quick syntax validation at midpoint
  try {
    evaluateMath(trimmed, { vars: { x: (xMin + xMax) / 2 }, angleMode });
  } catch {
    // Also try x=1 in case midpoint was 0 (e.g. 1/x or ln(x))
    try {
      evaluateMath(trimmed, { vars: { x: 1.2345 }, angleMode });
    } catch {
      return { segments: [], valid: false };
    }
  }

  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  const ySpan = Math.max(1e-6, yMax - yMin);
  const clipMax = ySpan * 4;

  for (let i = 0; i <= samples; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const y = tryEvaluateMath(trimmed, { vars: { x }, angleMode });
    if (y === null || Math.abs(y) > Math.max(Math.abs(yMax), Math.abs(yMin)) + clipMax) {
      if (current.length > 1) segments.push(current);
      current = [];
      continue;
    }
    const prev = current.at(-1);
    // Break asymptote jumps (e.g. tan(x) or 1/x)
    if (prev && Math.abs(y - prev.y) > ySpan * 1.6) {
      if (current.length > 1) segments.push(current);
      current = [{ x, y }];
    } else {
      current.push({ x, y });
    }
  }
  if (current.length > 1) segments.push(current);
  return { segments, valid: true };
}

export function findRoots(expr: string, xMin: number, xMax: number, angleMode: "rad" | "deg"): number[] {
  const roots: number[] = [];
  const steps = 400;
  const f = (x: number) => tryEvaluateMath(expr, { vars: { x }, angleMode });
  let prevX = xMin;
  let prevY = f(prevX);

  for (let i = 1; i <= steps; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const y = f(x);
    if (prevY !== null && y !== null) {
      if (Math.abs(y) < 1e-8) {
        roots.push(Number(x.toFixed(4)));
      } else if ((prevY < 0 && y > 0) || (prevY > 0 && y < 0)) {
        // Bisection refine (skip vertical asymptotes)
        if (Math.abs(y - prevY) < 100) {
          let a = prevX;
          let b = x;
          let fa = prevY;
          for (let iter = 0; iter < 30; iter += 1) {
            const m = (a + b) / 2;
            const fm = f(m);
            if (fm === null) break;
            if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) {
              a = m;
              fa = fm;
            } else {
              b = m;
            }
          }
          const root = Number(((a + b) / 2).toFixed(4));
          const check = f(root);
          if (check !== null && Math.abs(check) < 1e-2) {
            if (!roots.some((r) => Math.abs(r - root) < 1e-3)) roots.push(root);
          }
        }
      }
    }
    prevX = x;
    prevY = y;
  }
  return roots.slice(0, 8);
}

export function numericalDerivative(expr: string, x0: number, angleMode: "rad" | "deg"): number | null {
  const h = 1e-5;
  const fPlus = tryEvaluateMath(expr, { vars: { x: x0 + h }, angleMode });
  const fMinus = tryEvaluateMath(expr, { vars: { x: x0 - h }, angleMode });
  if (fPlus === null || fMinus === null) return null;
  return (fPlus - fMinus) / (2 * h);
}

/** Composite Simpson's rule for definite integral \int_a^b f(x) dx */
export function definiteIntegral(expr: string, a: number, b: number, angleMode: "rad" | "deg", n = 200): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === b) return 0;
  const evenN = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / evenN;
  const fa = tryEvaluateMath(expr, { vars: { x: a }, angleMode });
  const fb = tryEvaluateMath(expr, { vars: { x: b }, angleMode });
  if (fa === null || fb === null) return null;
  let sum = fa + fb;
  for (let i = 1; i < evenN; i += 1) {
    const val = tryEvaluateMath(expr, { vars: { x: a + i * h }, angleMode });
    if (val === null) return null;
    sum += (i % 2 === 0 ? 2 : 4) * val;
  }
  return (h / 3) * sum;
}
