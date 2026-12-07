import { writeCsv } from "~/lib/csv";
import type { LayoutPage } from "~/lib/mupdf/layout";
import { type ColumnKind, type Sheet, writeXlsx } from "~/lib/xlsx";
import { type Grid, gridsOf } from "./detect";
import { furnitureOf, stitch } from "./document";
import { type Line, pageOf } from "./page";
import { cellValue, documentDecimal, isoDay, planColumn } from "./values";

type Value = string | number | undefined;

export type Table = { pages: number[]; header: string[] | null; kinds: ColumnKind[]; rows: Value[][] };

export type Found = { tables: Table[]; pages: number; textless: number[] };

export type Names = { table: (number: number) => string; all: string; column: (number: number) => string };

export type Picked = { table: Table; number: number };

export type SheetMode = "sheets" | "single";

function breathe() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

export async function findTables(layouts: LayoutPage[], locale: string, onProgress?: (value: number) => void, pause: () => Promise<void> = breathe): Promise<Found> {
  const pages = layouts.map(pageOf);
  const furniture = furnitureOf(pages);
  const grids: Grid[][] = [];
  const kept: Line[][] = [];
  let mark = performance.now();
  for (const page of pages) {
    const lines = page.lines.filter((line) => !furniture.has(line));
    kept.push(lines);
    grids.push(gridsOf(page, lines));
    onProgress?.((page.index + 1) / pages.length);
    if (performance.now() - mark > 25) {
      await pause();
      mark = performance.now();
    }
  }
  const stitched = stitch(grids, kept);
  const decimal = documentDecimal(stitched.flatMap((table) => table.rows.flat()));
  const tables = stitched.map((table): Table => {
    const width = table.columns.length;
    const plans = Array.from({ length: width }, (_, column) => planColumn(table.rows.map((row) => row[column]), decimal, locale));
    return {
      pages: table.pages,
      header: table.header,
      kinds: plans.map((plan) => plan.kind),
      rows: table.rows.map((row) => row.map((text, column) => cellValue(text, plans[column], locale))),
    };
  });
  return { tables, pages: pages.length, textless: pages.filter((page) => page.textless).map((page) => page.index) };
}

export function headersOf(table: Table, names: Names) {
  return table.kinds.map((_, column) => table.header?.[column] || names.column(column + 1));
}

function plain(value: Value, kind: ColumnKind) {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (kind === "date") return isoDay(value);
  if (kind === "money" && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6) return value.toFixed(2);
  return String(value);
}

export function tableCsv(table: Table, names: Names) {
  const rows = table.rows.map((row) => table.kinds.map((kind, column) => plain(row[column], kind)));
  return writeCsv([headersOf(table, names), ...rows], ",", true);
}

function decimalOf(locale: string) {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

export function tableTsv(table: Table, names: Names, locale: string) {
  const decimal = decimalOf(locale);
  const flat = (text: string) => text.replace(/[\t\r\n]+/g, " ");
  const rows = table.rows.map((row) =>
    table.kinds.map((kind, column) => {
      const value = row[column];
      const text = plain(value, kind);
      return flat(typeof value === "number" && kind !== "date" ? text.replace(".", decimal) : text);
    }),
  );
  return [headersOf(table, names).map(flat), ...rows].map((row) => row.join("\t")).join("\n");
}

export function previewRows(table: Table, locale: string) {
  return table.rows.map((row) =>
    table.kinds.map((kind, column) => {
      const value = row[column];
      if (typeof value !== "number") return value ?? "";
      if (kind === "date") return isoDay(value);
      const decimals = kind === "money" ? 2 : 0;
      return value.toLocaleString(locale, { useGrouping: false, minimumFractionDigits: decimals, maximumFractionDigits: 10 });
    }),
  );
}

function widthOf(header: string, values: string[]) {
  const longest = values.slice(0, 300).reduce((widest, text) => Math.max(widest, text.length), header.length);
  return Math.min(60, Math.max(10, longest + 2));
}

function sheetOf(table: Table, name: string, names: Names): Sheet {
  const headers = headersOf(table, names);
  return {
    name,
    columns: headers.map((header, column) => ({
      header,
      kind: table.kinds[column],
      width: widthOf(
        header,
        table.rows.map((row) => plain(row[column], table.kinds[column])),
      ),
    })),
    rows: table.rows,
  };
}

function combinedKind(kinds: ColumnKind[]): ColumnKind {
  const typed = kinds.filter((kind) => kind !== "text");
  if (typed.length === 0) return "text";
  if (typed[0] === "date") return "date";
  const numbers = typed.filter((kind) => kind !== "date");
  return numbers.every((kind) => kind === "money") ? "money" : "number";
}

function singleSheet(tables: Table[], name: string, names: Names): Sheet {
  const width = Math.max(...tables.map((table) => table.kinds.length));
  const kinds = Array.from({ length: width }, (_, column) => combinedKind(tables.flatMap((table) => (column < table.kinds.length ? [table.kinds[column]] : []))));
  const fitted = (value: Value, own: ColumnKind, column: number): Value => {
    if (typeof value !== "number" || (own === "date") === (kinds[column] === "date")) return value;
    return plain(value, own);
  };
  const rows: Value[][] = [];
  for (const [index, table] of tables.entries()) {
    if (index > 0) rows.push([], headersOf(table, names));
    for (const row of table.rows) rows.push(row.map((value, column) => fitted(value, table.kinds[column], column)));
  }
  const first = headersOf(tables[0], names);
  const headers = Array.from({ length: width }, (_, column) => first[column] ?? names.column(column + 1));
  return {
    name,
    columns: headers.map((header, column) => ({
      header,
      kind: kinds[column],
      width: widthOf(
        header,
        rows.map((row) => String(row[column] ?? "")),
      ),
    })),
    rows,
  };
}

export function workbook(picked: Picked[], mode: SheetMode, names: Names) {
  if (mode === "single" && picked.length > 1) return writeXlsx([singleSheet(picked.map((item) => item.table), names.all, names)]);
  return writeXlsx(picked.map((item) => sheetOf(item.table, names.table(item.number), names)));
}
