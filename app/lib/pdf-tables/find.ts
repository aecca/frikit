import type { LayoutPage } from "~/lib/mupdf/layout";
import type { ColumnKind } from "~/lib/xlsx";
import { type Grid, gridsOf } from "./detect";
import { furnitureOf, stitch } from "./document";
import { type Line, pageOf } from "./page";
import { cellValue, documentDecimal, isoDay, planColumn } from "./values";

export type Value = string | number | undefined;

export type Table = { pages: number[]; header: string[] | null; kinds: ColumnKind[]; rows: Value[][] };

export type Found = { tables: Table[]; pages: number; textless: number[] };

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

export function headersOf(table: Table, names: { column: (number: number) => string }) {
  return table.kinds.map((_, column) => table.header?.[column] || names.column(column + 1));
}

export function cellText(value: Value, kind: ColumnKind) {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (kind === "date") return isoDay(value);
  if (kind === "money" && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6) return value.toFixed(2);
  return String(value);
}
