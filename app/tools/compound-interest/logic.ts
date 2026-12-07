import { writeCsv } from "~/lib/csv";
import { parseNumberRows } from "~/lib/numbers";
import { writeXlsx } from "~/lib/xlsx";

export const rateKinds = ["effective", "nominal", "monthly"] as const;

export type RateKind = (typeof rateKinds)[number];

export type Compounding = 12 | 4 | 1;

export type CompoundInput = {
  initial: number;
  monthlyContribution: number;
  ratePct: number;
  kind: RateKind;
  compoundsPerYear: Compounding;
  years: number;
  inflationPct: number;
};

export type CompoundYearRow = {
  year: number;
  contributed: number;
  interest: number;
  balance: number;
  realBalance: number;
};

export type CompoundResult = {
  monthlyRate: number;
  effectiveRate: number;
  finalBalance: number;
  realFinalBalance: number;
  totalContributed: number;
  totalInterest: number;
  rows: CompoundYearRow[];
};

const cents = (value: number) => Number(value.toFixed(2));

const orZero = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);

export function monthlyRate(ratePct: number, kind: RateKind, compoundsPerYear: Compounding = 12) {
  const rate = ratePct / 100;
  if (kind === "effective") return (1 + rate) ** (1 / 12) - 1;
  if (kind === "monthly") return rate;
  return (1 + rate / compoundsPerYear) ** (compoundsPerYear / 12) - 1;
}

export function effectiveAnnual(monthly: number) {
  return (1 + monthly) ** 12 - 1;
}

export function calculateCompound(input: CompoundInput): CompoundResult {
  const initial = orZero(input.initial);
  const monthly = orZero(input.monthlyContribution);
  const rate = monthlyRate(orZero(input.ratePct), input.kind, input.compoundsPerYear);
  const years = Math.max(1, Math.min(80, Math.floor(Number.isFinite(input.years) ? input.years : 10)));
  const inflation = orZero(input.inflationPct) / 100;

  let balance = initial;
  let contributed = initial;
  const rows: CompoundYearRow[] = [];
  for (let year = 1; year <= years; year += 1) {
    for (let month = 0; month < 12; month += 1) {
      balance = balance * (1 + rate) + monthly;
      contributed += monthly;
    }
    rows.push({
      year,
      contributed: cents(contributed),
      interest: cents(Math.max(0, balance - contributed)),
      balance: cents(balance),
      realBalance: cents(balance / (1 + inflation) ** year),
    });
  }

  const last = rows[rows.length - 1];
  return {
    monthlyRate: rate,
    effectiveRate: effectiveAnnual(rate),
    finalBalance: last.balance,
    realFinalBalance: last.realBalance,
    totalContributed: last.contributed,
    totalInterest: last.interest,
    rows,
  };
}

export type Flow = { amount: number; day: number | null };

export type FlowProblem = "unread" | "mixed" | "dates";

export type FlowReading = { flows: Flow[]; dated: boolean; unread: string[]; problem: FlowProblem | null };

type DateParts = { year: number; first: number; second: number; iso: boolean };

const dayMs = 86_400_000;

function dateParts(text: string): DateParts | null {
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (iso) return { year: Number(iso[1]), first: Number(iso[2]), second: Number(iso[3]), iso: true };
  const local = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(text);
  if (!local) return null;
  const year = local[3].length === 2 ? 2000 + Number(local[3]) : Number(local[3]);
  return { year, first: Number(local[1]), second: Number(local[2]), iso: false };
}

function dayNumber(year: number, month: number, day: number) {
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  const valid = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return valid ? time / dayMs : null;
}

function localDayFirst(locale: string) {
  const parts = new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).formatToParts(Date.UTC(2024, 0, 15));
  return parts.findIndex((part) => part.type === "day") < parts.findIndex((part) => part.type === "month");
}

export function readFlows(text: string, locale: string): FlowReading {
  const plain: number[] = [];
  const dated: { amount: number; date: DateParts; text: string }[] = [];
  const unread: string[] = [];

  for (const row of parseNumberRows(text, locale, { amounts: true })) {
    const numbers = row.cells.filter((cell) => cell.value !== null);
    const others = row.cells.filter((cell) => cell.value === null);
    const date = others.length === 1 ? dateParts(others[0].text) : null;
    if (others.length === 0) plain.push(...numbers.map((cell) => cell.value as number));
    else if (date && numbers.length === 1 && row.cells.length === 2) dated.push({ amount: numbers[0].value as number, date, text: others[0].text });
    else unread.push(...others.map((cell) => cell.text));
  }

  const none = (problem: FlowProblem | null, isDated = false): FlowReading => ({ flows: [], dated: isDated, unread, problem });
  if (unread.length > 0) return none("unread", dated.length > 0);
  if (dated.length === 0) return { flows: plain.map((amount) => ({ amount, day: null })), dated: false, unread, problem: null };
  if (plain.length > 0) return none("mixed", true);

  const local = dated.filter((flow) => !flow.date.iso);
  const dayFirstSeen = local.some((flow) => flow.date.first > 12);
  const monthFirstSeen = local.some((flow) => flow.date.second > 12);
  if (dayFirstSeen && monthFirstSeen) return none("dates", true);
  const dayFirst = dayFirstSeen || (!monthFirstSeen && localDayFirst(locale));

  const flows: Flow[] = [];
  for (const flow of dated) {
    const { year, first, second, iso } = flow.date;
    const day = iso ? dayNumber(year, first, second) : dayFirst ? dayNumber(year, second, first) : dayNumber(year, first, second);
    if (day === null) unread.push(flow.text);
    else flows.push({ amount: flow.amount, day });
  }
  if (unread.length > 0) return none("unread", true);
  return { flows: flows.sort((a, b) => (a.day ?? 0) - (b.day ?? 0)), dated: true, unread, problem: null };
}

export type FlowRow = Flow & { cumulative: number; discounted: number; discountedCumulative: number };

export type Recovery = { periods: number; day: number | null };

export type FlowEvaluation = {
  npv: number;
  irrs: number[];
  payback: Recovery | null;
  discountedPayback: Recovery | null;
  rows: FlowRow[];
};

function timesOf(flows: Flow[]) {
  const start = flows[0]?.day ?? 0;
  return flows.map((flow, index) => (flow.day === null ? index : (flow.day - start) / 365));
}

function presentValue(amounts: number[], times: number[], growth: number) {
  return amounts.reduce((total, amount, index) => total + amount * growth ** -times[index], 0);
}

function internalRates(amounts: number[], times: number[]) {
  if (!amounts.some((amount) => amount < 0) || !amounts.some((amount) => amount > 0)) return [];
  const value = (growth: number) => presentValue(amounts, times, growth);
  const low = Math.log(0.01);
  const high = Math.log(101);
  const steps = 4000;
  const roots: number[] = [];
  let previous = Math.exp(low);
  let previousValue = value(previous);
  for (let step = 1; step <= steps; step += 1) {
    const growth = Math.exp(low + ((high - low) * step) / steps);
    const current = value(growth);
    if (Number.isFinite(current) && Number.isFinite(previousValue)) {
      if (current === 0) roots.push(growth - 1);
      else if (previousValue !== 0 && Math.sign(current) !== Math.sign(previousValue)) {
        let a = previous;
        let b = growth;
        const sign = Math.sign(previousValue);
        for (let i = 0; i < 200 && b - a > 1e-15 * b; i += 1) {
          const middle = (a + b) / 2;
          if (Math.sign(value(middle)) === sign) a = middle;
          else b = middle;
        }
        roots.push((a + b) / 2 - 1);
      }
    }
    previous = growth;
    previousValue = current;
  }
  return roots;
}

function recovery(amounts: number[], cumulative: number[], flows: Flow[]): Recovery | null {
  const last = cumulative.findLastIndex((value) => value < 0);
  if (last === -1) return { periods: 0, day: flows[0]?.day ?? null };
  if (last === cumulative.length - 1) return null;
  const next = last + 1;
  if (flows[next].day !== null) return { periods: next, day: flows[next].day };
  return { periods: last + -cumulative[last] / amounts[next], day: null };
}

function running(values: number[]) {
  let total = 0;
  return values.map((value) => (total += value));
}

export function evaluateFlows(flows: Flow[], ratePct: number): FlowEvaluation {
  const amounts = flows.map((flow) => flow.amount);
  const times = timesOf(flows);
  const growth = 1 + ratePct / 100;
  const discounted = amounts.map((amount, index) => amount * growth ** -times[index]);
  const cumulative = running(amounts);
  const discountedCumulative = running(discounted);
  return {
    npv: discountedCumulative[discountedCumulative.length - 1] ?? 0,
    irrs: internalRates(amounts, times),
    payback: recovery(amounts, cumulative, flows),
    discountedPayback: recovery(discounted, discountedCumulative, flows),
    rows: flows.map((flow, index) => ({
      ...flow,
      cumulative: cumulative[index],
      discounted: discounted[index],
      discountedCumulative: discountedCumulative[index],
    })),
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
