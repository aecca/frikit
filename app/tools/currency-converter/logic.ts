import { writeCsv } from "~/lib/csv";
import { type ArsKind, type FxBoard, type FxQuote, sourceNames } from "~/lib/fx-client";
import { writeXlsx } from "~/lib/xlsx";

export const currencies = [
  { code: "USD", symbol: "US$" },
  { code: "PEN", symbol: "S/" },
  { code: "MXN", symbol: "MX$" },
  { code: "BRL", symbol: "R$" },
  { code: "COP", symbol: "COP$" },
  { code: "CLP", symbol: "CLP$" },
  { code: "ARS", symbol: "ARS$" },
  { code: "EUR", symbol: "€" },
  { code: "GBP", symbol: "£" },
  { code: "UYU", symbol: "$U" },
  { code: "BOB", symbol: "Bs" },
  { code: "PYG", symbol: "₲" },
  { code: "DOP", symbol: "RD$" },
  { code: "GTQ", symbol: "Q" },
  { code: "CRC", symbol: "₡" },
  { code: "JPY", symbol: "¥" },
  { code: "CAD", symbol: "CA$" },
  { code: "CHF", symbol: "CHF" },
];

export type QuoteMode = "buy" | "mid" | "sell";

function quoteOf(board: FxBoard, code: string, arsKind: ArsKind): FxQuote | null {
  if (code === "ARS") return board.ars[arsKind] ?? (arsKind === "oficial" ? (board.quotes.ARS ?? null) : null);
  return board.quotes[code] ?? null;
}

function priceOf(quote: FxQuote, mode: QuoteMode) {
  if (mode === "buy") return quote.buy ?? quote.rate;
  if (mode === "sell") return quote.sell ?? quote.rate;
  return quote.rate;
}

export type Leg = { code: string; quote: FxQuote };

export type Conversion =
  | { legs: Leg[]; missing: string[]; result: null }
  | { legs: Leg[]; missing: []; result: number; unit: number; inverse: number };

export function convert(board: FxBoard, amount: number, from: string, to: string, mode: QuoteMode, arsKind: ArsKind): Conversion {
  const legs: Leg[] = [];
  const missing: string[] = [];
  const prices = new Map<string, number>([["USD", 1]]);
  for (const code of new Set([from, to])) {
    if (code === "USD") continue;
    const quote = quoteOf(board, code, arsKind);
    if (quote) {
      legs.push({ code, quote });
      prices.set(code, priceOf(quote, mode));
    } else missing.push(code);
  }
  const fromPrice = prices.get(from);
  const toPrice = prices.get(to);
  if (missing.length > 0 || !fromPrice || !toPrice) return { legs, missing, result: null };
  const unit = toPrice / fromPrice;
  return { legs, missing: [], result: amount * unit, unit, inverse: 1 / unit };
}

export type Reference = { code: string; kind?: ArsKind; name?: string; quote: FxQuote };

export function references(board: FxBoard): Reference[] {
  const list: Reference[] = [];
  for (const code of ["PEN", "BRL", "COP", "CLP"]) {
    const quote = board.quotes[code];
    if (quote && quote.source !== "saved" && quote.source !== "market") list.push({ code, name: sourceNames[quote.source], quote });
  }
  for (const kind of ["oficial", "blue", "bolsa"] as const) {
    const quote = board.ars[kind];
    if (quote) list.push({ code: "ARS", kind, quote });
  }
  return list;
}

export function minorUnits(code: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

export function formatRate(value: number, locale: string) {
  const options: Intl.NumberFormatOptions =
    value >= 100 ? { maximumFractionDigits: 2 } : value >= 1 ? { maximumFractionDigits: 4 } : { maximumSignificantDigits: 4 };
  return new Intl.NumberFormat(locale, options).format(value);
}

export const historyKeys = ["PEN", "MXN", "BRL", "COP", "CLP", "ARS", "ARS_BLUE", "ARS_MEP", "EUR", "GBP", "JPY", "CAD", "CHF"] as const;

export type HistoryKey = (typeof historyKeys)[number];

export type HistorySource = "bcrp" | "ptax" | "trm" | "observed" | "argentinadatos" | "ecb";

export type HistoryPoint = { date: string; rate: number; buy?: number; sell?: number };

export type FxHistory = { source: HistorySource; points: HistoryPoint[] };

const historySources: Record<HistoryKey, HistorySource> = {
  PEN: "bcrp",
  MXN: "ecb",
  BRL: "ptax",
  COP: "trm",
  CLP: "observed",
  ARS: "argentinadatos",
  ARS_BLUE: "argentinadatos",
  ARS_MEP: "argentinadatos",
  EUR: "ecb",
  GBP: "ecb",
  JPY: "ecb",
  CAD: "ecb",
  CHF: "ecb",
};

export function historyKeyFor(code: string, arsKind: ArsKind): HistoryKey | null {
  if (code === "ARS") return arsKind === "oficial" ? "ARS" : arsKind === "blue" ? "ARS_BLUE" : arsKind === "bolsa" ? "ARS_MEP" : null;
  return historyKeys.find((key) => key === code) ?? null;
}

const positive = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

export function readHistory(key: HistoryKey, payload: unknown): FxHistory | null {
  if (!payload || typeof payload !== "object") return null;
  const { source, points } = payload as { source?: unknown; points?: unknown };
  if (!Array.isArray(points)) return null;
  const read: HistoryPoint[] = [];
  for (const item of points as { date?: unknown; rate?: unknown; buy?: unknown; sell?: unknown }[]) {
    const date = typeof item?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : null;
    const buy = positive(item?.buy);
    const sell = positive(item?.sell);
    const rate = positive(item?.rate);
    if (!date) continue;
    if (buy && sell && buy !== sell) read.push({ date, buy, sell, rate: (buy + sell) / 2 });
    else if (sell) read.push({ date, sell, rate: sell });
    else if (rate) read.push({ date, rate });
  }
  if (read.length === 0) return null;
  read.sort((a, b) => a.date.localeCompare(b.date));
  const fallback = key === "BRL" && typeof source === "string" && /frankfurter/i.test(source);
  return { source: fallback ? "ecb" : historySources[key], points: read };
}

export type SeriesStats = {
  latest: number;
  first: number;
  min: number;
  max: number;
  avg: number;
  changeAbs: number;
  changePct: number;
  minDate: string;
  maxDate: string;
};

export function computeSeriesStats(points: HistoryPoint[]): SeriesStats | null {
  if (points.length === 0) return null;
  let min = points[0].rate;
  let max = points[0].rate;
  let minDate = points[0].date;
  let maxDate = points[0].date;
  let sum = 0;
  for (const p of points) {
    sum += p.rate;
    if (p.rate < min) {
      min = p.rate;
      minDate = p.date;
    }
    if (p.rate > max) {
      max = p.rate;
      maxDate = p.date;
    }
  }
  const first = points[0].rate;
  const latest = points[points.length - 1].rate;
  const changeAbs = latest - first;
  const changePct = first > 0 ? (changeAbs / first) * 100 : 0;
  return {
    latest,
    first,
    min,
    max,
    avg: sum / points.length,
    changeAbs,
    changePct,
    minDate,
    maxDate,
  };
}

export type HistoryHeaders = { date: string; buy: string; sell: string; mid: string; rate: string };

function historyTable(points: HistoryPoint[], headers: HistoryHeaders) {
  const twoSided = points.some((p) => p.buy !== undefined);
  return {
    twoSided,
    header: twoSided ? [headers.date, headers.buy, headers.sell, headers.mid] : [headers.date, headers.rate],
    rows: points.map((p) => (twoSided ? [p.date, p.buy, p.sell, p.buy !== undefined ? p.rate : undefined] : [p.date, p.rate])),
  };
}

export function historyToCsv(points: HistoryPoint[], headers: HistoryHeaders): string {
  const table = historyTable(points, headers);
  return writeCsv([table.header, ...table.rows.map((row) => row.map((cell) => (cell === undefined ? "" : String(cell))))]);
}

export function historyToXlsx(key: HistoryKey, points: HistoryPoint[], headers: HistoryHeaders): Uint8Array {
  const table = historyTable(points, headers);
  return writeXlsx([
    {
      name: `USD-${key}`,
      columns: table.header.map((header, index) => ({ header, kind: index === 0 ? "text" : "number", width: 14 })),
      rows: table.rows,
    },
  ]);
}
