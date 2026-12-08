import { writeCsv } from "~/lib/csv";
import { cellText, headersOf, type Table, type Value } from "~/lib/pdf-tables/find";
import { isoDay } from "~/lib/pdf-tables/values";
import { type ColumnKind, type Sheet, writeXlsx } from "~/lib/xlsx";

export type Names = { table: (number: number) => string; all: string; column: (number: number) => string };

export type Picked = { table: Table; number: number };

export type SheetMode = "sheets" | "single";

export function tableCsv(table: Table, names: Names) {
  const rows = table.rows.map((row) => table.kinds.map((kind, column) => cellText(row[column], kind)));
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
      const text = cellText(value, kind);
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
        table.rows.map((row) => cellText(row[column], table.kinds[column])),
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
    return cellText(value, own);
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
