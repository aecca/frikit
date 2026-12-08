const BCRP_MONTHS: Record<string, string> = {
  ene: "01",
  feb: "02",
  mar: "03",
  abr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  ago: "08",
  set: "09",
  sep: "09",
  oct: "10",
  nov: "11",
  dic: "12",
};

export type BcrpPeriod = { name: string; values?: string[] };

export type SbsTable = { source: string; through: string; published: [string, number][] };

export function parseBcrpDate(raw: string): string | null {
  const parts = raw.trim().split(".");
  if (parts.length !== 3) return null;
  const dd = parts[0].padStart(2, "0");
  const mm = BCRP_MONTHS[parts[1].slice(0, 3).toLowerCase()];
  if (!mm) return null;
  const yy = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
  return `${yy}-${mm}-${dd}`;
}

export function sbsUrl(today: string) {
  return `https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04640PD/json/2015-01-01/${today}`;
}

export function shiftDate(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function nextWeekday(date: string) {
  let next = shiftDate(date, 1);
  while ([0, 6].includes(new Date(`${next}T00:00:00Z`).getUTCDay())) next = shiftDate(next, 1);
  return next;
}

export function sbsTable(periods: BcrpPeriod[]): SbsTable | null {
  const closes: [string, number][] = [];
  for (const period of periods) {
    const date = parseBcrpDate(period.name);
    const rate = Number(period.values?.[0]);
    if (date && Number.isFinite(rate) && rate > 0) closes.push([date, rate]);
  }
  if (closes.length === 0) return null;
  closes.sort(([left], [right]) => left.localeCompare(right));
  return {
    source: "BCRP PD04640PD (TC Sistema bancario SBS, venta)",
    through: nextWeekday(closes[closes.length - 1][0]),
    published: closes.map(([date, rate]): [string, number] => [shiftDate(date, 1), rate]),
  };
}
