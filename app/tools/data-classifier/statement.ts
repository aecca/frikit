import type { LayoutPage } from "~/lib/mupdf/layout";
import { cellText, findTables, type Found, headersOf, type Table, type Value } from "~/lib/pdf-tables/find";

export type Statement = { headers: string[]; rows: string[][]; textCol: number; amountCol: number | null };

export type Statements = { tables: Statement[]; main: number; textless: number[]; scanned: boolean };

type Names = { column: (number: number) => string };

const balance = /saldo|balance/i;

function letters(value: Value) {
  return typeof value === "string" ? (value.match(/\p{L}/gu)?.length ?? 0) : 0;
}

function textColumn(table: Table) {
  let best = -1;
  let most = 0;
  for (const [column, kind] of table.kinds.entries()) {
    if (kind !== "text") continue;
    const cells = table.rows.map((row) => row[column]);
    const filled = new Set(cells.filter((cell) => typeof cell === "string" && cell.trim() !== ""));
    const average = cells.reduce((sum: number, cell) => sum + letters(cell), 0) / Math.max(1, cells.length);
    if (average >= 3 && filled.size >= Math.min(2, cells.length) && average > most) {
      best = column;
      most = average;
    }
  }
  return best;
}

function isAmount(table: Table, column: number) {
  const kind = table.kinds[column];
  return kind === "money" || kind === "number";
}

function amountColumn(table: Table) {
  let best: number | null = null;
  let top = -1;
  for (const column of table.kinds.keys()) {
    if (!isAmount(table, column)) continue;
    const score = (balance.test(table.header?.[column] ?? "") ? 0 : 2) + (table.kinds[column] === "money" ? 1 : 0);
    if (score > top) {
      best = column;
      top = score;
    }
  }
  return best;
}

function statementOf(table: Table, textCol: number, names: Names): Statement {
  return {
    headers: headersOf(table, names),
    rows: table.rows.map((row) => table.kinds.map((kind, column) => cellText(row[column], kind))),
    textCol,
    amountCol: amountColumn(table),
  };
}

export function statementsOf(found: Found, names: Names): Statements {
  const scanned = found.pages > 0 && found.textless.length === found.pages;
  const described = found.tables.flatMap((table) => {
    const textCol = textColumn(table);
    return textCol < 0 ? [] : [{ table, textCol }];
  });
  const priced = described.filter(({ table }) => table.kinds.some((_, column) => isAmount(table, column)));
  const tables = (priced.length > 0 ? priced : described).map(({ table, textCol }) => statementOf(table, textCol, names));
  const main = tables.reduce((largest, table, index) => (table.rows.length > tables[largest].rows.length ? index : largest), 0);
  return { tables, main, textless: found.textless, scanned };
}

export async function readStatements(layouts: LayoutPage[], locale: string, names: Names, onProgress?: (value: number) => void, pause?: () => Promise<void>) {
  return statementsOf(await findTables(layouts, locale, onProgress, pause), names);
}
