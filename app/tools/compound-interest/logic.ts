import { writeCsv } from "~/lib/csv";
import { writeXlsx } from "~/lib/xlsx";

export type CompoundInput = {
  initial: number;
  monthlyContribution: number;
  annualRatePct: number;
  years: number;
  inflationPct: number;
  compoundsPerYear: 12 | 4 | 1;
};

export type CompoundYearRow = {
  year: number;
  contributed: number;
  interest: number;
  balance: number;
  realBalance: number;
};

export type CompoundResult = {
  finalBalance: number;
  realFinalBalance: number;
  totalContributed: number;
  totalInterest: number;
  rows: CompoundYearRow[];
};

export function calculateCompound(input: CompoundInput): CompoundResult {
  const initial = Math.max(0, Number.isFinite(input.initial) ? input.initial : 0);
  const monthly = Math.max(0, Number.isFinite(input.monthlyContribution) ? input.monthlyContribution : 0);
  const rAnnual = Math.max(0, Number.isFinite(input.annualRatePct) ? input.annualRatePct : 0) / 100;
  const years = Math.max(1, Math.min(80, Math.floor(Number.isFinite(input.years) ? input.years : 10)));
  const infl = Math.max(0, Number.isFinite(input.inflationPct) ? input.inflationPct : 0) / 100;

  // Convert nominal annual rate compounded n times/year to effective monthly rate
  const effAnnual = Math.pow(1 + rAnnual / input.compoundsPerYear, input.compoundsPerYear) - 1;
  const effMonthly = Math.pow(1 + effAnnual, 1 / 12) - 1;

  let balance = initial;
  let contributed = initial;
  const rows: CompoundYearRow[] = [];

  for (let y = 1; y <= years; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      balance = balance * (1 + effMonthly) + monthly;
      contributed += monthly;
    }
    const realBalance = infl > 0 ? balance / Math.pow(1 + infl, y) : balance;
    rows.push({
      year: y,
      contributed: Number(contributed.toFixed(2)),
      interest: Number(Math.max(0, balance - contributed).toFixed(2)),
      balance: Number(balance.toFixed(2)),
      realBalance: Number(realBalance.toFixed(2)),
    });
  }

  const last = rows[rows.length - 1];
  return {
    finalBalance: last.balance,
    realFinalBalance: last.realBalance,
    totalContributed: last.contributed,
    totalInterest: last.interest,
    rows,
  };
}

export type CashFlowEvaluation = {
  npv: number;
  irr: number | null; // annualized/period decimal (e.g. 0.184 = 18.4%)
  paybackPeriod: number | null; // fractional period when cumulative >= 0
  totalInflow: number;
  totalOutflow: number;
  cumulative: number[];
};

export function parseCashFlows(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

export function calculateNpv(flows: number[], discountRatePct: number): number {
  const r = discountRatePct / 100;
  return flows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);
}

export function calculateIrr(flows: number[]): number | null {
  if (flows.length < 2) return null;
  const hasNeg = flows.some((f) => f < 0);
  const hasPos = flows.some((f) => f > 0);
  if (!hasNeg || !hasPos) return null;

  const npvAt = (r: number) => flows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);

  // Bracket search from -0.95 to +10.0
  const grid = [-0.95, -0.8, -0.5, -0.2, 0, 0.05, 0.1, 0.2, 0.4, 0.8, 1.5, 3, 6, 10];
  let lo: number | null = null;
  let hi: number | null = null;
  for (let i = 0; i < grid.length - 1; i += 1) {
    const v1 = npvAt(grid[i]);
    const v2 = npvAt(grid[i + 1]);
    if (Math.abs(v1) < 1e-9) return grid[i];
    if ((v1 > 0 && v2 < 0) || (v1 < 0 && v2 > 0)) {
      lo = grid[i];
      hi = grid[i + 1];
      break;
    }
  }
  if (lo === null || hi === null) return null;

  let low: number = lo;
  let high: number = hi;
  let vLo = npvAt(low);
  for (let iter = 0; iter < 80; iter += 1) {
    const mid = (low + high) / 2;
    const vMid = npvAt(mid);
    if (Math.abs(vMid) < 1e-8) return mid;
    if ((vLo > 0 && vMid > 0) || (vLo < 0 && vMid < 0)) {
      low = mid;
      vLo = vMid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
}

export function evaluateCashFlows(flows: number[], discountRatePct: number): CashFlowEvaluation {
  const npv = calculateNpv(flows, discountRatePct);
  const irr = calculateIrr(flows);
  const cumulative: number[] = [];
  let sum = 0;
  let paybackPeriod: number | null = null;
  let totalInflow = 0;
  let totalOutflow = 0;

  for (let i = 0; i < flows.length; i += 1) {
    const cf = flows[i];
    if (cf >= 0) totalInflow += cf;
    else totalOutflow += Math.abs(cf);
    const prev = sum;
    sum += cf;
    cumulative.push(Number(sum.toFixed(2)));
    if (paybackPeriod === null && i > 0 && prev < 0 && sum >= 0 && cf > 0) {
      paybackPeriod = Number((i - 1 + Math.abs(prev) / cf).toFixed(2));
    }
  }

  return {
    npv: Number(npv.toFixed(2)),
    irr,
    paybackPeriod,
    totalInflow: Number(totalInflow.toFixed(2)),
    totalOutflow: Number(totalOutflow.toFixed(2)),
    cumulative,
  };
}

export function compoundToCsv(rows: CompoundYearRow[], headers: string[]): string {
  return writeCsv([
    headers,
    ...rows.map((r) => [String(r.year), String(r.contributed), String(r.interest), String(r.balance), String(r.realBalance)]),
  ]);
}

export function compoundToXlsx(rows: CompoundYearRow[], headers: string[]): Uint8Array {
  return writeXlsx([
    {
      name: "Proyeccion",
      columns: [
        { header: headers[0], kind: "number", width: 8 },
        { header: headers[1], kind: "money", width: 16 },
        { header: headers[2], kind: "money", width: 16 },
        { header: headers[3], kind: "money", width: 16 },
        { header: headers[4], kind: "money", width: 18 },
      ],
      rows: rows.map((r) => [r.year, r.contributed, r.interest, r.balance, r.realBalance]),
    },
  ]);
}
