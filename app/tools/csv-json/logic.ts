import {
  declaredDelimiter,
  decodeBytes,
  type Delimiter,
  delimiters,
  detectDelimiter,
  looksLikeHeader,
  parseCsv,
  quoteCsv,
} from "~/lib/csv";
import { baseName } from "~/lib/files";
import { formatJson, type JsonError } from "~/lib/json";

export { decodeBytes, delimiters, detectDelimiter, looksLikeHeader, parseCsv, type Delimiter };

export type CsvOptions = { delimiter?: Delimiter; header?: boolean; numbers?: boolean };

export type Cell = string | number | null;

export type CsvTable = { delimiter: Delimiter; header: boolean; names: string[]; rows: Cell[][] };

export type CsvProblem = "json" | "shape" | "mixed" | "empty";

export type Conversion =
  | { to: "json"; text: string; rows: number; columns: number; delimiter: Delimiter; header: boolean }
  | { to: "csv"; text: string; rows: number; columns: number; list?: string }
  | { to: "csv"; problem: CsvProblem; error?: JsonError };

type RawJson = { rawJSON: string };

const json = JSON as JSON & { rawJSON?: (text: string) => RawJson; isRawJSON?: (value: unknown) => value is RawJson };
const pointNumber = /^-?(?:0|[1-9]\d{0,14})(?:\.\d+)?$/;
const commaNumber = /^-?(?:0|[1-9]\d{0,14})(?:,\d+)?$/;

export function looksLikeJson(text: string) {
  return /^\ufeff?\s*[[{]/.test(text);
}

function widest(rows: unknown[][]) {
  let width = 0;
  for (const row of rows) if (row.length > width) width = row.length;
  return width;
}

function columnNames(header: string[], width: number) {
  const taken = new Set<string>();
  return Array.from({ length: width }, (_, index) => {
    const name = header[index]?.trim() || `col${index + 1}`;
    let unique = name;
    for (let copy = 2; taken.has(unique); copy++) unique = `${name}_${copy}`;
    taken.add(unique);
    return unique;
  });
}

function exactNumber(cell: string, decimal: "." | ",") {
  if (!(decimal === "." ? pointNumber : commaNumber).test(cell)) return undefined;
  const written = decimal === "," ? cell.replace(",", ".") : cell;
  const value = Number(written);
  const plain = written.includes(".") ? written.replace(/\.?0+$/, "") : written;
  return String(value) === (plain === "-0" ? "0" : plain) ? value : undefined;
}

function numberColumns(records: string[][], width: number, delimiter: Delimiter) {
  const decimals: ("." | ",")[] = delimiter === "," ? ["."] : [".", ","];
  return Array.from({ length: width }, (_, column) =>
    decimals.find((decimal) => {
      let seen = false;
      for (const record of records) {
        const cell = record[column]?.trim() ?? "";
        if (cell === "") continue;
        if (exactNumber(cell, decimal) === undefined) return false;
        seen = true;
      }
      return seen;
    }),
  );
}

export function readCsv(text: string, options: CsvOptions = {}): CsvTable {
  const delimiter = options.delimiter ?? detectDelimiter(text);
  const parsed = parseCsv(declaredDelimiter(text) ? text.slice(text.indexOf("\n") + 1) : text, delimiter);
  const header = options.header ?? looksLikeHeader(parsed);
  const records = header ? parsed.slice(1) : parsed;
  const columns = widest(parsed);
  const numbers = options.numbers === false ? [] : numberColumns(records, columns, delimiter);
  const cell = (record: string[], column: number): Cell => {
    const value = record[column] ?? "";
    const decimal = numbers[column];
    if (!decimal) return value;
    return value.trim() === "" ? null : (exactNumber(value.trim(), decimal) ?? value);
  };
  return {
    delimiter,
    header,
    names: columnNames(header ? parsed[0] : [], columns),
    rows: records.map((record) =>
      Array.from({ length: header ? columns : record.length }, (_, column) => cell(record, column)),
    ),
  };
}

export function tableData(table: CsvTable) {
  return table.header
    ? table.rows.map((row) => Object.fromEntries(table.names.map((name, column) => [name, row[column]])))
    : table.rows;
}

function tableJson(table: CsvTable) {
  if (table.rows.length === 0) return "[]";
  const keys = table.names.map((name) => `    ${JSON.stringify(name)}: `);
  const rows = table.rows.map((row) =>
    table.header
      ? `  {\n${keys.map((key, column) => key + JSON.stringify(row[column])).join(",\n")}\n  }`
      : `  [${row.map((cell) => JSON.stringify(cell)).join(", ")}]`,
  );
  return `[\n${rows.join(",\n")}\n]`;
}

export function csvToJson(text: string, options: CsvOptions = {}): Conversion {
  const table = readCsv(text, options);
  return {
    to: "json",
    text: tableJson(table),
    rows: table.rows.length,
    columns: table.names.length,
    delimiter: table.delimiter,
    header: table.header,
  };
}

function parseKeepingNumbers(text: string): unknown {
  return JSON.parse(text, (_key, value: unknown, context?: { source?: string }) =>
    typeof value === "number" && context?.source !== undefined && json.rawJSON ? json.rawJSON(context.source) : value,
  );
}

function isRaw(value: unknown): value is RawJson {
  return json.isRawJSON?.(value) ?? false;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !isRaw(value);
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (isRaw(value)) return value.rawJSON;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function flatten(value: Record<string, unknown>, prefix: string, cells: Map<string, string>) {
  for (const [key, inner] of Object.entries(value)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (isObject(inner) && Object.keys(inner).length > 0) flatten(inner, name, cells);
    else cells.set(name, cellText(inner));
  }
}

type Lines = { lines: string[][]; header: boolean; list?: string };

function linesOf(value: unknown): Lines | CsvProblem {
  let items: unknown[];
  let list: string | undefined;
  if (Array.isArray(value)) items = value;
  else if (isObject(value)) {
    const lists = Object.entries(value).filter(
      ([, inner]) => Array.isArray(inner) && inner.length > 0 && inner.every((item) => Array.isArray(item) || isObject(item)),
    );
    if (lists.length === 1 && Array.isArray(lists[0][1])) {
      list = lists[0][0];
      items = lists[0][1];
    } else items = [value];
  } else return "shape";
  if (items.length === 0) return "empty";
  if (items.every((item) => Array.isArray(item))) return { lines: items.map((item) => item.map(cellText)), header: false, list };
  if (items.every(isObject)) {
    const records = items.map((item) => {
      const cells = new Map<string, string>();
      flatten(item, "", cells);
      return cells;
    });
    const names = [...new Set(records.flatMap((cells) => [...cells.keys()]))];
    if (names.length === 0) return "empty";
    return { lines: [names, ...records.map((cells) => names.map((name) => cells.get(name) ?? ""))], header: true, list };
  }
  if (items.some((item) => Array.isArray(item) || isObject(item))) return "mixed";
  return { lines: items.map((item) => [cellText(item)]), header: false, list };
}

export function valueToCsv(value: unknown, delimiter: Delimiter): Conversion {
  const table = linesOf(value);
  if (typeof table === "string") return { to: "csv", problem: table };
  return {
    to: "csv",
    text: table.lines.map((line) => line.map((cell) => quoteCsv(cell, delimiter)).join(delimiter)).join("\r\n"),
    rows: table.lines.length - (table.header ? 1 : 0),
    columns: widest(table.lines),
    ...(table.list ? { list: table.list } : {}),
  };
}

export function jsonToCsv(text: string, delimiter: Delimiter): Conversion {
  let value: unknown;
  try {
    value = parseKeepingNumbers(text.replace(/^\ufeff/, ""));
  } catch {
    const checked = formatJson(text, "none");
    return { to: "csv", problem: "json", ...(checked.valid ? {} : { error: checked.error }) };
  }
  return valueToCsv(value, delimiter);
}

export function convert(text: string, options: CsvOptions & { output: Delimiter }): Conversion {
  return looksLikeJson(text) ? jsonToCsv(text, options.output) : csvToJson(text, options);
}

export function outputDelimiter(locale: string): Delimiter {
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value;
  return decimal === "," ? ";" : ",";
}

export function outputName(source: string | null, to: "json" | "csv", fallback: string) {
  return `${source ? baseName(source) : fallback}.${to}`;
}
