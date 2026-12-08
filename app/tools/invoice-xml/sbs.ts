import type { Invoice } from "./model";

export type SbsTable = { through: string; published: [string, number][] };

export type SbsRate = { rate: number; published: string };

export type SbsLookup = SbsRate | "later" | "missing";

const day = /^\d{4}-\d{2}-\d{2}$/;

export function readSbsTable(payload: unknown): SbsTable | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const { through, published } = payload as { through?: unknown; published?: unknown };
  if (typeof through !== "string" || !day.test(through) || !Array.isArray(published) || published.length === 0) return undefined;
  const rows: [string, number][] = [];
  for (const row of published) {
    if (!Array.isArray(row) || row.length !== 2) return undefined;
    const [date, rate] = row;
    if (typeof date !== "string" || !day.test(date) || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      return undefined;
    }
    rows.push([date, rate]);
  }
  rows.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return { through, published: rows };
}

export function sbsRateOn(table: SbsTable, date: string): SbsLookup {
  if (date > table.through) return "later";
  let low = 0;
  let high = table.published.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (table.published[middle][0] <= date) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  if (found < 0) return "missing";
  const [published, rate] = table.published[found];
  return { rate, published };
}

export function needsSbsRate(invoice: Invoice): invoice is Invoice & { issued: string } {
  return (
    invoice.country === "PE" &&
    invoice.currency === "USD" &&
    (invoice.type === "invoice" || invoice.type === "receipt") &&
    invoice.issued !== undefined &&
    day.test(invoice.issued)
  );
}

export function inSoles(amount: number, rate: number) {
  return Math.round(Number((amount * rate * 100).toPrecision(12))) / 100;
}

let cached: SbsTable | null = null;
let pending: Promise<SbsTable | null> | null = null;

export function loadSbsTable(): Promise<SbsTable | null> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch("/api/fx?mode=sbs")
    .then((response) => (response.ok ? response.json() : null))
    .then((payload: unknown) => {
      cached = readSbsTable(payload) ?? null;
      return cached;
    })
    .catch(() => null)
    .finally(() => {
      pending = null;
    });
  return pending;
}
