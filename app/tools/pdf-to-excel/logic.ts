import { writeCsv } from "~/lib/csv";
import { type Cell, type Column, type ColumnKind, type Sheet, writeXlsx } from "~/lib/xlsx";

export type PdfCellItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ColumnSensitivity = "tight" | "balanced" | "wide";

export type PageTable = {
  page: number;
  rows: string[][];
};

type Span = { x0: number; x1: number; text: string };
type Band = { x0: number; x1: number };

const gapMultiplier: Record<ColumnSensitivity, number> = {
  tight: 0.55,
  balanced: 0.95,
  wide: 1.6,
};

function median(values: number[], fallback: number) {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? fallback;
}

export function extractTableFromPageItems(
  rawItems: PdfCellItem[],
  sensitivity: ColumnSensitivity = "balanced",
): string[][] {
  const items = rawItems
    .map((item) => ({
      ...item,
      str: item.str.replace(/\s+/g, " ").trim(),
      width: Math.max(1, item.width || item.str.length * Math.max(4, item.height * 0.5)),
      height: Math.max(4, item.height || 10),
    }))
    .filter((item) => item.str.length > 0);

  if (items.length === 0) return [];

  const medHeight = median(
    items.map((item) => item.height),
    10,
  );
  const rowTolerance = Math.max(3, medHeight * 0.45);
  const cellGap = Math.max(6, medHeight * gapMultiplier[sensitivity]);

  // 1) Group items into visual lines (top-to-bottom in PDF space = descending y)
  const sortedByY = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lineGroups: { y: number; items: PdfCellItem[] }[] = [];
  for (const item of sortedByY) {
    const last = lineGroups.at(-1);
    if (last && Math.abs(item.y - last.y) <= rowTolerance) {
      last.items.push(item);
      last.y = (last.y * (last.items.length - 1) + item.y) / last.items.length;
    } else {
      lineGroups.push({ y: item.y, items: [item] });
    }
  }

  // 2) Merge adjacent fragments inside the same cell into spans
  const lines: Span[][] = lineGroups.map((group) => {
    const ordered = [...group.items].sort((a, b) => a.x - b.x);
    const spans: Span[] = [];
    for (const item of ordered) {
      const prev = spans.at(-1);
      const gap = prev ? item.x - prev.x1 : Number.POSITIVE_INFINITY;
      if (prev && gap <= cellGap) {
        prev.x1 = Math.max(prev.x1, item.x + item.width);
        prev.text = `${prev.text} ${item.str}`.replace(/\s+/g, " ").trim();
      } else {
        spans.push({ x0: item.x, x1: item.x + item.width, text: item.str });
      }
    }
    return spans;
  });

  // 3) Build horizontal column bands from multi-cell rows (skipping wide title spans)
  const minX = Math.min(...lines.flatMap((line) => line.map((s) => s.x0)));
  const maxX = Math.max(...lines.flatMap((line) => line.map((s) => s.x1)));
  const pageSpan = Math.max(1, maxX - minX);
  const multiLines = lines.filter((line) => line.length >= 2);
  const sourceLines = multiLines.length > 0 ? multiLines : lines;

  const intervals = sourceLines
    .flatMap((line) => line)
    .filter((span) => span.x1 - span.x0 <= pageSpan * 0.65 || sourceLines.every((l) => l.length === 1))
    .sort((a, b) => a.x0 - b.x0);

  const bandGap = Math.max(2, medHeight * 0.25);
  const bands: Band[] = [];
  for (const span of intervals) {
    const last = bands.at(-1);
    if (last && span.x0 <= last.x1 + bandGap) {
      last.x1 = Math.max(last.x1, span.x1);
    } else {
      bands.push({ x0: span.x0, x1: span.x1 });
    }
  }

  if (bands.length === 0) {
    return lines.map((line) => [line.map((s) => s.text).join(" ")]);
  }

  // 4) Map each span to its best matching column band
  const rawRows: string[][] = lines.map((line) => {
    const row = Array<string>(bands.length).fill("");
    for (const span of line) {
      let bestCol = 0;
      let bestOverlap = -1;
      for (let c = 0; c < bands.length; c += 1) {
        const overlap = Math.min(span.x1, bands[c].x1) - Math.max(span.x0, bands[c].x0);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestCol = c;
        }
      }
      if (bestOverlap <= 0) {
        const center = (span.x0 + span.x1) / 2;
        let bestDist = Number.POSITIVE_INFINITY;
        for (let c = 0; c < bands.length; c += 1) {
          const bandCenter = (bands[c].x0 + bands[c].x1) / 2;
          const dist = Math.abs(center - bandCenter);
          if (dist < bestDist) {
            bestDist = dist;
            bestCol = c;
          }
        }
      }
      row[bestCol] = row[bestCol] ? `${row[bestCol]} ${span.text}` : span.text;
    }
    return row;
  });

  // Drop completely empty columns
  const usedCols = bands
    .map((_, idx) => idx)
    .filter((idx) => rawRows.some((row) => row[idx].trim().length > 0));

  return rawRows
    .map((row) => usedCols.map((idx) => row[idx]))
    .filter((row) => row.some((cell) => cell.trim().length > 0));
}

export function parseTableNumber(raw: string): { value: number; isMoney: boolean } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isMoney = /(?:^|[\s-])(?:S\/|US\$|R\$|\$|€|£|MXN|PEN|COP|USD)/i.test(trimmed);
  let clean = trimmed
    .replace(/(?:S\/|US\$|R\$|\$|€|£|MXN|PEN|COP|USD)/gi, "")
    .replace(/\s+/g, "");
  // Parenthesized negative accounting amounts: (1,234.50) -> -1234.50
  if (/^\([^()]+\)$/.test(clean)) clean = `-${clean.slice(1, -1)}`;
  // Support 1,234.56 and 1.234,56
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(clean)) {
    clean = clean.replace(/,/g, "");
  } else if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(clean)) {
    clean = clean.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d+,\d{1,2}$/.test(clean)) {
    clean = clean.replace(",", ".");
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(clean)) return null;
  // Avoid turning IDs like 20100047218 or 000123 into floats if leading zero or >= 11 digits integer
  const digits = clean.replace(/^-/, "");
  if (!digits.includes(".") && ((digits.length > 1 && digits.startsWith("0")) || digits.length >= 11)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? { value: num, isMoney } : null;
}

function normalizeMatrix(rows: string[][]): string[][] {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return rows.map((row) => (row.length < width ? [...row, ...Array<string>(width - row.length).fill("")] : row));
}

export function combineTables(pages: PageTable[]): string[][] {
  return normalizeMatrix(pages.flatMap((entry) => entry.rows));
}

function toXlsxSheet(name: string, rawRows: string[][], firstRowHeader: boolean, columnLabel: (index: number) => string): Sheet {
  const rows = normalizeMatrix(rawRows);
  const width = rows[0]?.length ?? 0;
  const headers = firstRowHeader && rows.length > 0
    ? rows[0].map((cell, index) => cell.trim() || columnLabel(index + 1))
    : Array.from({ length: width }, (_, index) => columnLabel(index + 1));
  const body = firstRowHeader ? rows.slice(1) : rows;

  const colStats = Array.from({ length: width }, () => ({ num: 0, money: 0, nonEmpty: 0, maxLen: 8 }));
  const typedRows: Cell[][] = body.map((row) =>
    row.map((raw, colIdx) => {
      const text = raw.trim();
      if (!text) return undefined;
      colStats[colIdx].nonEmpty += 1;
      colStats[colIdx].maxLen = Math.min(48, Math.max(colStats[colIdx].maxLen, text.length + 2));
      const parsed = parseTableNumber(text);
      if (parsed) {
        colStats[colIdx].num += 1;
        if (parsed.isMoney) colStats[colIdx].money += 1;
        return parsed.value;
      }
      return text;
    }),
  );

  const columns: Column[] = headers.map((header, idx) => {
    const stat = colStats[idx];
    const kind: ColumnKind =
      stat.nonEmpty > 0 && stat.num / stat.nonEmpty >= 0.7
        ? stat.money > 0
          ? "money"
          : "number"
        : "text";
    return {
      header,
      kind,
      width: Math.min(48, Math.max(10, header.length + 3, stat.maxLen)),
    };
  });

  return { name, columns, rows: typedRows };
}

export function buildPdfExcelBytes({
  pages,
  mode,
  firstRowHeader,
  combinedName,
  pageSheetName,
  columnLabel,
}: {
  pages: PageTable[];
  mode: "combined" | "per-page";
  firstRowHeader: boolean;
  combinedName: string;
  pageSheetName: (page: number) => string;
  columnLabel: (index: number) => string;
}): Uint8Array {
  const nonEmpty = pages.filter((p) => p.rows.length > 0);
  if (mode === "combined" || nonEmpty.length <= 1) {
    const rows = combineTables(nonEmpty);
    return writeXlsx([toXlsxSheet(combinedName, rows, firstRowHeader, columnLabel)]);
  }
  const sheets = nonEmpty.map((entry) => toXlsxSheet(pageSheetName(entry.page), entry.rows, firstRowHeader, columnLabel));
  return writeXlsx(sheets);
}

export function tablesToCsv(pages: PageTable[]): string {
  return writeCsv(combineTables(pages));
}

export function tablesToTsv(pages: PageTable[]): string {
  return combineTables(pages)
    .map((row) => row.map((cell) => cell.replace(/\t|\r?\n/g, " ")).join("\t"))
    .join("\n");
}
