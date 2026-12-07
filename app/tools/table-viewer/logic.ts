import {
  amountFormat,
  type ColumnHints,
  type ColumnType,
  cellValue,
  dateFormat,
  dayFirst,
  inferColumn,
  isBlankCell,
  isoDate,
} from "~/lib/columns";
import { type Delimiter, declaredDelimiter, decodeBytes, detectDelimiter, parseCsv, writeCsv } from "~/lib/csv";
import { decimalOf } from "~/lib/numbers";
import { normalize, queryWords } from "~/lib/search";
import {
  type Book,
  type BookCell,
  formatBookNumber,
  formatKind,
  momentOf,
  type NumberCell,
  readWorkbook,
  serialOf,
  sniffTableFile,
  tableXlsx,
} from "~/lib/xlsx";

export type TableSheet = { name: string; rows: string[][] };

export type TableData = {
  format: "xlsx" | "csv";
  sheets: TableSheet[];
  delimiter: Delimiter | null;
  values: WeakMap<readonly string[], readonly (NumberCell | null)[]>;
};

export type TableProblem = "legacy" | "protected" | "unsupported" | "unreadable";

export type SortState = { column: number; direction: "asc" | "desc" } | null;

export type ReadOptions = { locale: string; booleans: { true: string; false: string } };

export type ValueAt = (row: readonly string[], column: number) => NumberCell | null;

type SortKeys = { groups: Uint8Array; keys: Float64Array };

export type Typing = {
  numeric: boolean[];
  valueAt: ValueAt;
  numberAt: (row: readonly string[], column: number) => number | null;
  locale: string;
  sortKeys: WeakMap<readonly (readonly string[])[], Map<number, SortKeys>>;
};

function shownCell(cell: BookCell | null, options: ReadOptions) {
  if (!cell) return "";
  if (cell.type === "number") return formatBookNumber(cell.value, cell.format, options.locale);
  if (cell.type === "boolean") return cell.value ? options.booleans.true : options.booleans.false;
  return cell.value;
}

function readBook(bytes: Uint8Array, options: ReadOptions): TableData | { problem: TableProblem } {
  let book: Book;
  try {
    book = readWorkbook(bytes);
  } catch {
    return { problem: "unreadable" };
  }
  if (book.sheets.length === 0) return { problem: "unsupported" };
  const values = new WeakMap<readonly string[], readonly (NumberCell | null)[]>();
  const sheets = book.sheets.map((sheet) => ({
    name: sheet.name,
    rows: sheet.rows.map((cells) => {
      const typed: (NumberCell | null)[] = [];
      let numbers = false;
      const row = cells.map((cell) => {
        if (cell?.type !== "number") {
          typed.push(null);
          return shownCell(cell, options);
        }
        const kind = formatKind(cell.format);
        const value = book.date1904 && (kind === "date" || kind === "datetime") ? cell.value + 1462 : cell.value;
        typed.push({ value, format: cell.format });
        numbers = true;
        return shownCell({ ...cell, value }, options);
      });
      if (numbers) values.set(row, typed);
      return row;
    }),
  }));
  return { format: "xlsx", sheets, delimiter: null, values };
}

export function parseTableBytes(bytes: Uint8Array, fileName: string, options: ReadOptions): TableData | { problem: TableProblem } {
  const kind = sniffTableFile(bytes, fileName);
  if (kind === "xlsx") return readBook(bytes, options);
  if (kind !== "text") return { problem: kind };
  const text = decodeBytes(bytes);
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(declaredDelimiter(text) ? text.slice(text.indexOf("\n") + 1) : text, delimiter);
  if (!rows.some((row) => row.some((cell) => cell.trim() !== ""))) return { problem: "unreadable" };
  const name = fileName.replace(/\.[^.]+$/, "") || "Datos";
  return { format: "csv", sheets: [{ name, rows }], delimiter, values: new WeakMap() };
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

export function columnHints(delimiter: Delimiter | null, locale: string): ColumnHints {
  return { decimal: delimiter === ";" ? "," : delimiter === "," ? "." : decimalOf(locale), dayFirst: dayFirst(locale) };
}

function* cellsOf(rows: readonly (readonly string[])[], column: number) {
  for (const row of rows) yield row[column] ?? "";
}

function typedText(text: string, column: ColumnType): NumberCell | null {
  const value = cellValue(text, column);
  if (!value) return null;
  if (value.type === "number") return { value: value.amount.value, format: amountFormat(value.amount, column.grouped) };
  const serial = serialOf(value.parts);
  return serial >= 1 ? { value: serial, format: dateFormat(value.parts, column.time) } : null;
}

export function typeColumns(data: TableData, body: readonly (readonly string[])[], width: number, locale: string): Typing {
  if (data.format === "xlsx") {
    const valueAt: ValueAt = (row, column) => data.values.get(row)?.[column] ?? null;
    const sample = body.slice(0, 500);
    const numeric = Array.from({ length: width }, (_, column) => {
      let seen = false;
      for (const row of sample) {
        if ((row[column] ?? "").trim() === "") continue;
        if (!valueAt(row, column)) return false;
        seen = true;
      }
      return seen;
    });
    return { numeric, valueAt, numberAt: (row, column) => valueAt(row, column)?.value ?? null, locale, sortKeys: new WeakMap() };
  }
  const hints = columnHints(data.delimiter, locale);
  const columns = Array.from({ length: width }, (_, column) => inferColumn(cellsOf(body, column), hints));
  return {
    numeric: columns.map((column) => column.kind !== "text"),
    valueAt: (row, column) => (columns[column]?.kind === "text" ? null : typedText(row[column] ?? "", columns[column])),
    numberAt: (row, column) => {
      const value = cellValue(row[column] ?? "", columns[column]);
      if (!value) return null;
      return value.type === "number" ? value.amount.value : serialOf(value.parts);
    },
    locale,
    sortKeys: new WeakMap(),
  };
}

const searchTexts = new WeakMap<readonly string[], string>();

function searchText(row: readonly string[]) {
  let text = searchTexts.get(row);
  if (text === undefined) {
    text = normalize(row.join("\u001f"));
    searchTexts.set(row, text);
  }
  return text;
}

function computeKeys(rows: readonly (readonly string[])[], column: number, typing: Typing): SortKeys {
  const count = rows.length;
  const groups = new Uint8Array(count);
  const keys = new Float64Array(count);
  const texts: string[] = [];
  const distinct = new Set<string>();
  for (let index = 0; index < count; index++) {
    const row = rows[index];
    const text = row[column] ?? "";
    if (isBlankCell(text)) {
      groups[index] = 2;
      continue;
    }
    const value = typing.numberAt(row, column);
    if (value !== null) {
      keys[index] = value;
      continue;
    }
    groups[index] = 1;
    texts[index] = text;
    distinct.add(text);
  }
  if (distinct.size > 0) {
    const collator = new Intl.Collator(typing.locale, { numeric: true, sensitivity: "base" });
    const ranks = new Map([...distinct].sort(collator.compare).map((text, rank) => [text, rank]));
    for (let index = 0; index < count; index++) if (groups[index] === 1) keys[index] = ranks.get(texts[index]) ?? 0;
  }
  return { groups, keys };
}

function keysOf(rows: readonly (readonly string[])[], column: number, typing: Typing) {
  let byColumn = typing.sortKeys.get(rows);
  if (!byColumn) {
    byColumn = new Map();
    typing.sortKeys.set(rows, byColumn);
  }
  let found = byColumn.get(column);
  if (!found) {
    found = computeKeys(rows, column, typing);
    byColumn.set(column, found);
  }
  return found;
}

export function sortRows<Row extends readonly string[]>(rows: readonly Row[], sort: NonNullable<SortState>, typing: Typing) {
  const count = rows.length;
  const { groups, keys } = keysOf(rows, sort.column, typing);
  const factor = sort.direction === "asc" ? 1 : -1;
  const order = Array.from({ length: count }, (_, index) => index);
  order.sort((a, b) => {
    const groupA = groups[a];
    const groupB = groups[b];
    if (groupA === 2 || groupB === 2) return groupA === groupB ? a - b : groupA === 2 ? 1 : -1;
    if (groupA !== groupB) return (groupA - groupB) * factor;
    return (keys[a] - keys[b]) * factor || a - b;
  });
  return order.map((index) => rows[index]);
}

export function filterRows({ body, query, dedupe, dropEmpty }: { body: string[][]; query: string; dedupe: boolean; dropEmpty: boolean }) {
  let rows = body;
  let removedDupes = 0;

  if (dropEmpty) rows = rows.filter((row) => row.some((cell) => cell.trim() !== ""));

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

  const words = queryWords(query);
  if (words.length > 0) {
    rows = rows.filter((row) => {
      const text = searchText(row);
      return words.every((word) => text.includes(word));
    });
  }

  return { rows, removedDupes };
}

export function csvDelimiter(locale: string): Delimiter {
  return decimalOf(locale) === "," ? ";" : ",";
}

export function exportTableCsv(headers: readonly string[], rows: readonly (readonly string[])[], delimiter: Delimiter) {
  return new Blob([writeCsv([[...headers], ...rows.map((row) => [...row])], delimiter, true)], { type: "text/csv;charset=utf-8" });
}

export function exportTableXlsx(name: string, headers: readonly string[], rows: readonly (readonly string[])[], valueAt: ValueAt) {
  return tableXlsx(
    name,
    headers,
    rows.map((row) => row.map((text, column) => valueAt(row, column) ?? text)),
  );
}

function uniqueKeys(headers: readonly string[]) {
  const taken = new Set<string>();
  return headers.map((header) => {
    let key = header;
    for (let copy = 2; taken.has(key); copy++) key = `${header} ${copy}`;
    taken.add(key);
    return key;
  });
}

function jsonValue(text: string, typed: NumberCell | null) {
  if (!typed) return text;
  const kind = formatKind(typed.format);
  if (kind === "date" || kind === "datetime") return isoDate(momentOf(typed.value), kind === "datetime");
  return kind === "time" || kind === "text" ? text : typed.value;
}

export function exportTableJson(headers: readonly string[], rows: readonly (readonly string[])[], valueAt: ValueAt) {
  const keys = uniqueKeys(headers);
  const objects = rows.map((row) => Object.fromEntries(keys.map((key, column) => [key, jsonValue(row[column] ?? "", valueAt(row, column))])));
  return new Blob([JSON.stringify(objects, null, 2)], { type: "application/json;charset=utf-8" });
}
