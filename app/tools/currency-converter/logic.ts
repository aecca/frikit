import { writeCsv } from "~/lib/csv";
import { writeXlsx } from "~/lib/xlsx";

export type HistoryPoint = {
  date: string;
  rate: number;
  buy?: number;
  sell?: number;
};

export type FxHistoryData = {
  currency: string;
  source: string;
  updatedAt: string;
  points: HistoryPoint[];
  offline?: boolean;
};

export type ArgentinaQuote = {
  casa: string;
  nombre: string;
  buy: number;
  sell: number;
  updatedAt: string;
};

export type FxLatestData = {
  base: "USD";
  updatedAt: string;
  rates: Record<string, number>;
  official: {
    pen?: { buy: number; sell: number; date: string; source: string };
    brl?: { buy: number; sell: number; date: string; source: string };
    cop?: { rate: number; date: string; source: string };
    clp?: { rate: number; date: string; source: string };
    ars?: ArgentinaQuote[];
  };
  offline?: boolean;
};

export type CurrencyMeta = {
  code: string;
  symbol: string;
  flag: string;
  hasHistory: boolean;
  decimals: number;
};

export const featuredCurrencies: CurrencyMeta[] = [
  { code: "USD", symbol: "US$", flag: "🇺🇸", hasHistory: false, decimals: 2 },
  { code: "PEN", symbol: "S/", flag: "🇵🇪", hasHistory: true, decimals: 3 },
  { code: "MXN", symbol: "MX$", flag: "🇲🇽", hasHistory: true, decimals: 3 },
  { code: "BRL", symbol: "R$", flag: "🇧🇷", hasHistory: true, decimals: 3 },
  { code: "COP", symbol: "COP$", flag: "🇨🇴", hasHistory: true, decimals: 2 },
  { code: "CLP", symbol: "CLP$", flag: "🇨🇱", hasHistory: true, decimals: 2 },
  { code: "ARS", symbol: "ARS$", flag: "🇦🇷", hasHistory: true, decimals: 2 },
  { code: "EUR", symbol: "€", flag: "🇪🇺", hasHistory: true, decimals: 4 },
  { code: "GBP", symbol: "£", flag: "🇬🇧", hasHistory: true, decimals: 4 },
  { code: "UYU", symbol: "$U", flag: "🇺🇾", hasHistory: false, decimals: 2 },
  { code: "BOB", symbol: "Bs", flag: "🇧🇴", hasHistory: false, decimals: 2 },
  { code: "PYG", symbol: "₲", flag: "🇵🇾", hasHistory: false, decimals: 0 },
  { code: "DOP", symbol: "RD$", flag: "🇩🇴", hasHistory: false, decimals: 2 },
  { code: "GTQ", symbol: "Q", flag: "🇬🇹", hasHistory: false, decimals: 2 },
  { code: "CRC", symbol: "₡", flag: "🇨🇷", hasHistory: false, decimals: 2 },
  { code: "JPY", symbol: "¥", flag: "🇯🇵", hasHistory: true, decimals: 2 },
  { code: "CAD", symbol: "CA$", flag: "🇨🇦", hasHistory: true, decimals: 4 },
  { code: "CHF", symbol: "CHF", flag: "🇨🇭", hasHistory: true, decimals: 4 },
];

export const historyOptions = [
  { key: "PEN", code: "PEN", label: "PEN · Perú (BCRP)" },
  { key: "MXN", code: "MXN", label: "MXN · México (BCE)" },
  { key: "BRL", code: "BRL", label: "BRL · Brasil (BCB PTAX)" },
  { key: "COP", code: "COP", label: "COP · Colombia (TRM)" },
  { key: "CLP", code: "CLP", label: "CLP · Chile (Observado)" },
  { key: "ARS", code: "ARS", label: "ARS · Argentina Oficial" },
  { key: "ARS_BLUE", code: "ARS", label: "ARS · Argentina Blue" },
  { key: "ARS_MEP", code: "ARS", label: "ARS · Argentina MEP" },
  { key: "EUR", code: "EUR", label: "EUR · Euro (BCE)" },
  { key: "GBP", code: "GBP", label: "GBP · Libra (BCE)" },
] as const;

export type HistoryKey = (typeof historyOptions)[number]["key"];

export const fallbackLatest: FxLatestData = {
  base: "USD",
  updatedAt: "2026-12-06T00:00:00.000Z",
  offline: true,
  rates: {
    USD: 1,
    PEN: 3.44,
    MXN: 19.65,
    BRL: 5.69,
    COP: 3523.12,
    CLP: 1026.1,
    ARS: 1645,
    EUR: 0.915,
    GBP: 0.766,
    UYU: 42.1,
    BOB: 6.91,
    PYG: 7850,
    DOP: 60.4,
    GTQ: 7.72,
    CRC: 512,
    JPY: 151.4,
    CAD: 1.39,
    CHF: 0.88,
  },
  official: {
    pen: { buy: 3.438, sell: 3.442, date: "2026-12-04", source: "BCRP (referencia offline)" },
    brl: { buy: 5.689, sell: 5.693, date: "2026-12-04", source: "BCB PTAX (referencia offline)" },
    cop: { rate: 3523.12, date: "2026-12-05", source: "TRM Colombia (referencia offline)" },
    clp: { rate: 1026.1, date: "2026-12-04", source: "BCCh Observado (referencia offline)" },
    ars: [
      { casa: "oficial", nombre: "Oficial", buy: 1595, sell: 1645, updatedAt: "2026-12-04" },
      { casa: "blue", nombre: "Blue", buy: 1640, sell: 1660, updatedAt: "2026-12-04" },
      { casa: "bolsa", nombre: "MEP", buy: 1615, sell: 1625, updatedAt: "2026-12-04" },
      { casa: "contadoconliqui", nombre: "CCL", buy: 1630, sell: 1642, updatedAt: "2026-12-04" },
    ],
  },
};

export function buildFallbackHistory(key: HistoryKey, days: number): FxHistoryData {
  const baseCode = key.startsWith("ARS") ? "ARS" : key;
  const anchor =
    key === "ARS_BLUE"
      ? 1660
      : key === "ARS_MEP"
        ? 1625
        : (fallbackLatest.rates[baseCode] ?? 1);
  const count = Math.min(days, 90);
  const points: HistoryPoint[] = [];
  const end = new Date("2026-12-05T12:00:00Z");
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - i);
    const wave = Math.sin(i * 0.23) * 0.012 + Math.cos(i * 0.08) * 0.008;
    const rate = Number((anchor * (1 + wave)).toFixed(anchor >= 100 ? 2 : 4));
    points.push({ date: d.toISOString().slice(0, 10), rate });
  }
  return {
    currency: key,
    source: "Referencia offline",
    updatedAt: "2026-12-05",
    points,
    offline: true,
  };
}

export function convertAmount(amount: number, from: string, to: string, rates: Record<string, number>): number {
  if (!Number.isFinite(amount)) return 0;
  const rFrom = from === "USD" ? 1 : rates[from];
  const rTo = to === "USD" ? 1 : rates[to];
  if (!rFrom || !rTo || rFrom <= 0 || rTo <= 0) return 0;
  return (amount / rFrom) * rTo;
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

export function historyToCsv(data: FxHistoryData, headers: { date: string; rate: string; buy: string; sell: string }): string {
  const hasBuySell = data.points.some((p) => p.buy !== undefined && p.sell !== undefined);
  const rows = [
    hasBuySell ? [headers.date, headers.buy, headers.sell, headers.rate] : [headers.date, headers.rate],
    ...data.points.map((p) =>
      hasBuySell
        ? [p.date, p.buy !== undefined ? String(p.buy) : "", p.sell !== undefined ? String(p.sell) : "", String(p.rate)]
        : [p.date, String(p.rate)],
    ),
  ];
  return writeCsv(rows);
}

export function historyToXlsx(data: FxHistoryData, headers: { date: string; rate: string; buy: string; sell: string }): Uint8Array {
  const hasBuySell = data.points.some((p) => p.buy !== undefined && p.sell !== undefined);
  return writeXlsx([
    {
      name: `USD-${data.currency}`.slice(0, 31),
      columns: hasBuySell
        ? [
            { header: headers.date, kind: "text", width: 14 },
            { header: headers.buy, kind: "number", width: 14 },
            { header: headers.sell, kind: "number", width: 14 },
            { header: headers.rate, kind: "number", width: 14 },
          ]
        : [
            { header: headers.date, kind: "text", width: 14 },
            { header: headers.rate, kind: "number", width: 14 },
          ],
      rows: data.points.map((p) =>
        hasBuySell ? [p.date, p.buy ?? p.rate, p.sell ?? p.rate, p.rate] : [p.date, p.rate],
      ),
    },
  ]);
}
