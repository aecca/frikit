import { decodeBytes, detectDelimiter, parseCsv, writeCsv } from "~/lib/csv";
import { recordOf, textOf } from "~/lib/stored";
import { isZipBytes, readXlsx, type Sheet, writeXlsx } from "~/lib/xlsx";

export type ClassifyRule = {
  id: string;
  category: string;
  patterns: string;
};

export type CategorySummary = {
  category: string;
  count: number;
  sum: number;
  percent: number;
};

export type ClassificationResult = {
  categories: string[];
  summary: CategorySummary[];
  totalSum: number;
};

export const sampleCsv = `Fecha,Concepto,Monto
2026-03-01,Uber viaje oficina,28.50
2026-03-02,Amazon Web Services nube,420.00
2026-03-03,Supermercado Wong compra,185.40
2026-03-04,Cabify aeropuerto,62.00
2026-03-05,Cloudflare Pro mensual,80.00
2026-03-06,Restaurante almuerzo equipo,142.00
2026-03-07,SUNAT pago impuestos,510.00
2026-03-08,Luz del Sur recibo,195.80
2026-03-09,Figma suscripcion anual,150.00
2026-03-10,Pago proveedor externo,310.00`;

export const defaultRules: ClassifyRule[] = [
  { id: "r1", category: "Transporte", patterns: "uber, cabify, didi, taxi, peaje, gasolina" },
  { id: "r2", category: "Software y nube", patterns: "aws, amazon web, cloudflare, figma, github, google cloud, openai" },
  { id: "r3", category: "Alimentación", patterns: "supermercado, restaurante, cafe, rappi, pedidosya, mercado" },
  { id: "r4", category: "Servicios e impuestos", patterns: "sunat, sat, dian, impuesto, luz, agua, internet, telefono" },
];

const keptRules = 200;

export function readRules(raw: unknown): ClassifyRule[] | null {
  if (!Array.isArray(raw)) return null;
  const rules: ClassifyRule[] = [];
  for (const item of raw.slice(0, keptRules)) {
    const record = recordOf(item);
    const id = textOf(record.id, 100);
    if (id && !rules.some((rule) => rule.id === id)) rules.push({ id, category: textOf(record.category, 200), patterns: textOf(record.patterns) });
  }
  return rules;
}

export function parseClassifierFile(bytes: Uint8Array, name: string): { headers: string[]; rows: string[][] } {
  let rawRows: string[][] = [];
  if (/\.xlsx$/i.test(name) || isZipBytes(bytes)) {
    const sheets = readXlsx(bytes);
    rawRows = sheets[0]?.rows ?? [];
  } else {
    const text = decodeBytes(bytes);
    rawRows = parseCsv(text, detectDelimiter(text));
  }
  const clean = rawRows.filter((row) => row.some((cell) => cell.trim() !== ""));
  if (clean.length === 0) return { headers: [], rows: [] };
  const width = clean.reduce((max, row) => Math.max(max, row.length), 0);
  const pad = (row: string[]) => (row.length < width ? [...row, ...Array<string>(width - row.length).fill("")] : row);
  const headers = pad(clean[0]).map((h, i) => h.trim() || `Col ${i + 1}`);
  const rows = clean.slice(1).map(pad);
  return { headers, rows };
}

export function parseAmount(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/(?:S\/|US\$|R\$|\$|€|£|MXN|PEN|COP|USD|\s)/gi, "");
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (/^\([^()]+\)$/.test(normalized)) normalized = `-${normalized.slice(1, -1)}`;
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(normalized)) normalized = normalized.replace(/,/g, "");
  else if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(normalized)) normalized = normalized.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d+,\d{1,2}$/.test(normalized)) normalized = normalized.replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

function matchesRule(value: string, patterns: string): boolean {
  const haystack = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  for (const rawPart of patterns.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    const regexMatch = /^\/(.+)\/([dgimsuvy]*)$/.exec(part);
    if (regexMatch) {
      try {
        const flags = regexMatch[2].includes("i") ? regexMatch[2] : `${regexMatch[2]}i`;
        if (new RegExp(regexMatch[1], flags).test(value)) return true;
      } catch {
        // Ignore invalid user regex while typing
      }
      continue;
    }
    const needle = part
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (needle && haystack.includes(needle)) return true;
  }
  return false;
}

export function classifyRows({
  rows,
  textCol,
  amountCol,
  rules,
  overrides,
  uncategorized,
}: {
  rows: string[][];
  textCol: number;
  amountCol: number | null;
  rules: ClassifyRule[];
  overrides: Record<number, string>;
  uncategorized: string;
}): ClassificationResult {
  const categories: string[] = [];
  const totals = new Map<string, { count: number; sum: number }>();

  rows.forEach((row, index) => {
    let category = overrides[index];
    if (!category) {
      const text = row[textCol] ?? "";
      const hit = rules.find((rule) => rule.category.trim() && matchesRule(text, rule.patterns));
      category = hit ? hit.category.trim() : uncategorized;
    }
    categories.push(category);
    const amount = amountCol !== null ? parseAmount(row[amountCol] ?? "") : 0;
    const prev = totals.get(category) ?? { count: 0, sum: 0 };
    totals.set(category, { count: prev.count + 1, sum: prev.sum + amount });
  });

  const totalSum = [...totals.values()].reduce((acc, item) => acc + Math.abs(item.sum), 0);
  const totalCount = Math.max(1, rows.length);
  const summary: CategorySummary[] = [...totals.entries()]
    .map(([category, stats]) => ({
      category,
      count: stats.count,
      sum: Number(stats.sum.toFixed(2)),
      percent: amountCol !== null && totalSum > 0 ? (Math.abs(stats.sum) / totalSum) * 100 : (stats.count / totalCount) * 100,
    }))
    .sort((a, b) => (amountCol !== null ? Math.abs(b.sum) - Math.abs(a.sum) : b.count - a.count));

  return { categories, summary, totalSum: Number([...totals.values()].reduce((acc, item) => acc + item.sum, 0).toFixed(2)) };
}

export function exportClassifiedXlsx({
  headers,
  rows,
  result,
  amountCol,
  labels,
}: {
  headers: string[];
  rows: string[][];
  result: ClassificationResult;
  amountCol: number | null;
  labels: { categoryCol: string; dataSheet: string; summarySheet: string; countCol: string; sumCol: string; shareCol: string };
}): Uint8Array {
  const dataSheet: Sheet = {
    name: labels.dataSheet,
    columns: [
      ...headers.map((header, idx) => ({
        header,
        kind: idx === amountCol ? ("money" as const) : ("text" as const),
        width: Math.min(40, Math.max(12, header.length + 4)),
      })),
      { header: labels.categoryCol, kind: "text", width: 22 },
    ],
    rows: rows.map((row, idx) => [
      ...row.map((cell, cIdx) => (cIdx === amountCol ? parseAmount(cell) : cell)),
      result.categories[idx] ?? "",
    ]),
  };

  const summarySheet: Sheet = {
    name: labels.summarySheet,
    columns: [
      { header: labels.categoryCol, kind: "text", width: 24 },
      { header: labels.countCol, kind: "number", width: 12 },
      ...(amountCol !== null ? [{ header: labels.sumCol, kind: "money" as const, width: 16 }] : []),
      { header: labels.shareCol, kind: "number", width: 12 },
    ],
    rows: result.summary.map((item) => [
      item.category,
      item.count,
      ...(amountCol !== null ? [item.sum] : []),
      Number(item.percent.toFixed(1)),
    ]),
  };

  return writeXlsx([dataSheet, summarySheet]);
}

export function exportClassifiedCsv(headers: string[], rows: string[][], categories: string[], categoryHeader: string): string {
  return writeCsv([[...headers, categoryHeader], ...rows.map((row, idx) => [...row, categories[idx] ?? ""])]);
}
