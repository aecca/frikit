import { declaredDelimiter, decodeBytes, type Delimiter, detectDelimiter, looksLikeHeader, parseCsv, writeCsv } from "./csv";
import { baseName } from "./files";
import { writeXlsx } from "./xlsx";

export const batchLimit = 10_000;

export type BatchTable = {
  name: string;
  delimiter: Delimiter;
  hasHeader: boolean;
  headers: string[];
  rows: string[][];
};

export type BatchResultRow = {
  input: string;
  valid: boolean;
  formatted: string;
  detail: string;
};

export type ExportLabels = {
  input: string;
  status: string;
  formatted: string;
  detail: string;
  valid: string;
  invalid: string;
};

export function parseBatchTable(
  name: string,
  bytes: Uint8Array,
  columnLabel: (index: number) => string = (index) => `Col ${index}`,
): BatchTable | null {
  const text = decodeBytes(bytes);
  const delimiter = detectDelimiter(text);
  const body = declaredDelimiter(text) ? text.slice(text.indexOf("\n") + 1) : text;
  const parsed = parseCsv(body, delimiter, batchLimit + 1);
  if (parsed.length === 0) return null;
  const hasHeader = looksLikeHeader(parsed);
  const records = (hasHeader ? parsed.slice(1) : parsed).slice(0, batchLimit);
  if (records.length === 0) return null;
  const width = parsed.reduce((max, row) => Math.max(max, row.length), 0);
  const headers = Array.from({ length: width }, (_, index) => {
    const raw = hasHeader ? parsed[0][index]?.trim() : "";
    return raw || columnLabel(index + 1);
  });
  const rows = records.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ""));
  return { name, delimiter, hasHeader, headers, rows };
}

export function pickDocumentColumn(rows: string[][], check: (value: string) => { valid: boolean }): number {
  const width = rows[0]?.length ?? 0;
  if (width <= 1) return 0;
  const sample = rows.slice(0, 60);
  let bestColumn = 0;
  let bestScore = -1;
  for (let col = 0; col < width; col += 1) {
    let validHits = 0;
    let idLike = 0;
    for (const row of sample) {
      const value = (row[col] ?? "").trim();
      if (!value) continue;
      if (check(value).valid) validHits += 1;
      else if (/\d/.test(value) && !value.includes("@") && value.length >= 6 && value.length <= 26) idLike += 1;
    }
    const score = validHits * 1000 + idLike;
    if (score > bestScore) {
      bestScore = score;
      bestColumn = col;
    }
  }
  return bestColumn;
}

export function buildExportData(
  table: BatchTable | null,
  results: BatchResultRow[],
  labels: ExportLabels,
): { headers: string[]; rows: string[][] } {
  const extraHeaders = [labels.status, labels.formatted, labels.detail];
  if (table) {
    return {
      headers: [...table.headers, ...extraHeaders],
      rows: results.map((result, index) => [
        ...(table.rows[index] ?? []),
        result.valid ? labels.valid : labels.invalid,
        result.valid ? result.formatted : "",
        result.detail,
      ]),
    };
  }
  return {
    headers: [labels.input, ...extraHeaders],
    rows: results.map((result) => [
      result.input,
      result.valid ? labels.valid : labels.invalid,
      result.valid ? result.formatted : "",
      result.detail,
    ]),
  };
}

export function exportBatchCsv(headers: string[], rows: string[][], delimiter: Delimiter = ","): Blob {
  return new Blob([writeCsv([headers, ...rows], delimiter, true)], { type: "text/csv;charset=utf-8" });
}

export function exportBatchXlsx(sheetName: string, headers: string[], rows: string[][]): Blob {
  const sample = rows.slice(0, 200);
  const columns = headers.map((header, index) => {
    let widest = header.length;
    for (const row of sample) widest = Math.max(widest, (row[index] ?? "").length);
    return { header, kind: "text" as const, width: Math.min(44, Math.max(12, widest + 3)) };
  });
  const bytes = writeXlsx([{ name: sheetName, columns, rows }]);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function batchExportName(sourceName: string | null, fallback: string, ext: "csv" | "xlsx") {
  return `${sourceName ? baseName(sourceName) : fallback}.${ext}`;
}
