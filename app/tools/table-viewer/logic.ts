import { decodeBytes, detectDelimiter, parseCsv, writeCsv } from "~/lib/csv";
import { isZipBytes, type ParsedSheet, readXlsx, writeXlsx } from "~/lib/xlsx";

export type TableData = {
  sheets: ParsedSheet[];
  format: "xlsx" | "csv";
};

export type SortState = { column: number; direction: "asc" | "desc" } | null;

export function parseTableBytes(bytes: Uint8Array, fileName: string): TableData {
  if (/\.xlsx$/i.test(fileName) || isZipBytes(bytes)) {
    const sheets = readXlsx(bytes);
    if (sheets.length > 0) return { sheets, format: "xlsx" };
  }
  const text = decodeBytes(bytes);
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(text, delimiter).filter((row) => row.some((cell) => cell.trim() !== ""));
  const name = fileName.replace(/\.[^.]+$/, "") || "Sheet1";
  return { sheets: [{ name, rows }], format: "csv" };
}

export function splitHeader(rows: string[][], hasHeader: boolean, columnFallback: (index: number) => string) {
  if (rows.length === 0) return { headers: [] as string[], body: [] as string[][] };
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const pad = (row: string[]) => (row.length < width ? [...row, ...Array<string>(width - row.length).fill("")] : row);
  if (hasHeader) {
    const raw = pad(rows[0]);
    const headers = raw.map((cell, index) => cell.trim() || columnFallback(index + 1));
    return { headers, body: rows.slice(1).map(pad) };
  }
  const headers = Array.from({ length: width }, (_, index) => columnFallback(index + 1));
  return { headers, body: rows.map(pad) };
}

function numericValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[$,€£%\s]/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function transformRows({
  body,
  query,
  dedupe,
  dropEmpty,
  sort,
}: {
  body: string[][];
  query: string;
  dedupe: boolean;
  dropEmpty: boolean;
  sort: SortState;
}) {
  let rows = body;
  let removedEmpty = 0;
  let removedDupes = 0;

  if (dropEmpty) {
    const kept = rows.filter((row) => row.some((cell) => cell.trim() !== ""));
    removedEmpty = rows.length - kept.length;
    rows = kept;
  }

  if (dedupe) {
    const seen = new Set<string>();
    const kept: string[][] = [];
    for (const row of rows) {
      const key = row.map((cell) => cell.trim()).join("\u001f");
      if (seen.has(key)) {
        removedDupes += 1;
        continue;
      }
      seen.add(key);
      kept.push(row);
    }
    rows = kept;
  }

  const needle = query.trim().toLowerCase();
  if (needle) {
    rows = rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(needle)));
  }

  if (sort) {
    const { column, direction } = sort;
    const factor = direction === "asc" ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const av = a[column] ?? "";
      const bv = b[column] ?? "";
      const an = numericValue(av);
      const bn = numericValue(bv);
      if (an !== null && bn !== null) return (an - bn) * factor;
      return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) * factor;
    });
  }

  return { rows, removedEmpty, removedDupes };
}

export function exportTableCsv(headers: string[], rows: string[][]) {
  return new Blob([writeCsv([headers, ...rows], ",", true)], { type: "text/csv;charset=utf-8" });
}

export function exportTableXlsx(name: string, headers: string[], rows: string[][]) {
  const columns = headers.map((header, index) => {
    const maxLen = rows
      .slice(0, 200)
      .reduce((max, row) => Math.max(max, (row[index] ?? "").length), header.length);
    return { header, kind: "text" as const, width: Math.min(48, Math.max(12, maxLen + 2)) };
  });
  const bytes = writeXlsx([{ name, columns, rows }]);
  return new Blob([bytes.slice()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function exportTableJson(headers: string[], rows: string[][]) {
  const objects = rows.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
  return new Blob([JSON.stringify(objects, null, 2)], { type: "application/json;charset=utf-8" });
}
