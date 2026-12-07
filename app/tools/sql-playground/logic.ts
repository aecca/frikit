import { type ColumnHints, type ColumnType, cellValue, dayFirst, inferColumn, isBlankCell, isoDate, parseDate } from "~/lib/columns";
import { declaredDelimiter, decodeBytes, detectDelimiter, parseCsv, writeCsv } from "~/lib/csv";
import { decimalOf } from "~/lib/numbers";
import { type Book, type BookCell, type Cell, formatKind, momentOf, readWorkbook, serialOf, sniffTableFile, writeXlsx } from "~/lib/xlsx";

export type TableSchema = {
  name: string;
  columns: { name: string; type: string; pk: boolean }[];
  rowCount: number;
};

export type SqlValue = string | number | null;

export type ResultRows = { columns: string[]; rows: SqlValue[][] };

export type QueryResult = ResultRows & { total: number; durationMs: number };

export type Affinity = "INTEGER" | "REAL" | "TEXT";

export type ImportTable = { name: string; columns: { name: string; type: Affinity }[]; rows: SqlValue[][] };

export type ImportProblem = "legacy" | "protected" | "unsupported" | "unreadable";

export const sampleDatabaseSql = `
CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  pais TEXT NOT NULL,
  plan TEXT NOT NULL
);

CREATE TABLE pedidos (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  fecha TEXT NOT NULL,
  categoria TEXT NOT NULL,
  monto REAL NOT NULL
);

INSERT INTO clientes VALUES
  (1, 'Andina SAC', 'PE', 'Pro'),
  (2, 'Norte Digital SA', 'MX', 'Empresa'),
  (3, 'Cafetal Tech SAS', 'CO', 'Pro'),
  (4, 'Pampa Studio SRL', 'AR', 'Básico'),
  (5, 'Litoral Apps Ltda', 'BR', 'Empresa');

INSERT INTO pedidos VALUES
  (101, 1, '2026-01-12', 'Licencias', 480.00),
  (102, 2, '2026-01-18', 'Soporte', 1250.50),
  (103, 1, '2026-02-04', 'Consultoría', 890.00),
  (104, 3, '2026-02-11', 'Licencias', 620.00),
  (105, 5, '2026-02-22', 'Infraestructura', 1940.00),
  (106, 2, '2026-03-03', 'Licencias', 740.00),
  (107, 4, '2026-03-14', 'Soporte', 210.00),
  (108, 5, '2026-03-21', 'Consultoría', 1120.75);
`;

export const sampleQuerySql = `SELECT
  c.pais,
  c.nombre,
  COUNT(p.id) AS pedidos,
  ROUND(SUM(p.monto), 2) AS total_usd
FROM clientes c
JOIN pedidos p ON p.cliente_id = c.id
GROUP BY c.id
ORDER BY total_usd DESC;`;

export function isSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  const sig = "SQLite format 3\0";
  for (let i = 0; i < sig.length; i += 1) {
    if (bytes[i] !== sig.charCodeAt(i)) return false;
  }
  return true;
}

export function sanitizeIdentifier(raw: string, fallback: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  if (!cleaned) return fallback;
  return /^\d/.test(cleaned) ? `t_${cleaned}` : cleaned;
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}


function uniqueName(name: string, taken: Set<string>) {
  let candidate = name;
  for (let copy = 2; taken.has(candidate); copy += 1) candidate = `${name}_${copy}`;
  taken.add(candidate);
  return candidate;
}

function columnNames(header: string[], width: number) {
  const taken = new Set<string>();
  return Array.from({ length: width }, (_, index) => uniqueName(sanitizeIdentifier(header[index] ?? "", `col_${index + 1}`), taken));
}

function widthOf(rows: readonly (readonly unknown[])[]) {
  return rows.reduce((widest, row) => Math.max(widest, row.length), 0);
}

function plainNumber(value: number) {
  return String(Number(value.toPrecision(15)));
}

function* cellsOf(rows: readonly (readonly string[])[], column: number) {
  for (const row of rows) yield row[column] ?? "";
}

function affinityOf(column: ColumnType): Affinity {
  if (column.kind === "number") return column.integer ? "INTEGER" : "REAL";
  return "TEXT";
}

function textValue(text: string, column: ColumnType): SqlValue {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (column.kind === "text") return trimmed;
  if (isBlankCell(trimmed)) return null;
  const value = cellValue(trimmed, column);
  if (!value) return trimmed;
  return value.type === "number" ? value.amount.value : isoDate(value.parts, column.time);
}

function csvTable(bytes: Uint8Array, name: string, locale: string): ImportTable | null {
  const text = decodeBytes(bytes);
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(declaredDelimiter(text) ? text.slice(text.indexOf("\n") + 1) : text, delimiter).filter((row) =>
    row.some((cell) => cell.trim() !== ""),
  );
  if (rows.length === 0) return null;
  const hints: ColumnHints = { decimal: delimiter === ";" ? "," : delimiter === "," ? "." : decimalOf(locale), dayFirst: dayFirst(locale) };
  const body = rows.slice(1);
  const width = widthOf(rows);
  const types = Array.from({ length: width }, (_, index) => inferColumn(cellsOf(body, index), hints));
  return {
    name,
    columns: columnNames(rows[0], width).map((column, index) => ({ name: column, type: affinityOf(types[index]) })),
    rows: body.map((row) => types.map((type, index) => textValue(row[index] ?? "", type))),
  };
}

type Entry = { kind: "number"; value: number } | { kind: "date"; value: number; time: boolean } | { kind: "text"; text: string } | null;

function entryOf(cell: BookCell | null): Entry {
  if (!cell || cell.type === "formula" || cell.type === "error") return null;
  if (cell.type === "boolean") return { kind: "number", value: cell.value ? 1 : 0 };
  if (cell.type === "text") {
    const text = cell.value.trim();
    return text === "" ? null : { kind: "text", text };
  }
  const kind = formatKind(cell.format);
  if (kind === "date" || kind === "datetime") return { kind: "date", value: cell.value, time: kind === "datetime" };
  if (kind === "time" && cell.value >= 0 && cell.value < 1) {
    const moment = momentOf(cell.value);
    return { kind: "text", text: isoDate(moment, true).slice(11) };
  }
  return { kind: "number", value: cell.value };
}

function bookColumn(entries: Entry[], hints: ColumnHints, date1904: boolean) {
  let numbers = 0;
  let dates = 0;
  let time = false;
  const texts: string[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    if (entry.kind === "number") numbers += 1;
    else if (entry.kind === "date") {
      dates += 1;
      time ||= entry.time;
    } else if (!isBlankCell(entry.text)) texts.push(entry.text);
  }
  const parsed = texts.length > 0 ? inferColumn(texts, hints) : null;
  const kind =
    parsed === null
      ? dates > 0 && numbers === 0
        ? "date"
        : dates === 0
          ? "number"
          : "text"
      : parsed.kind === "number" && dates === 0
        ? "number"
        : parsed.kind === "date" && numbers === 0
          ? "date"
          : "text";
  const withTime = time || (kind === "date" && parsed?.time === true);
  const values = entries.map((entry): SqlValue => {
    if (!entry) return null;
    if (entry.kind === "number") return kind === "text" ? plainNumber(entry.value) : entry.value;
    if (entry.kind === "date") return isoDate(momentOf(entry.value, date1904), kind === "date" ? withTime : entry.time);
    if (kind === "text") return entry.text;
    if (isBlankCell(entry.text)) return null;
    if (!parsed) return entry.text;
    const value = cellValue(entry.text, parsed);
    if (!value) return entry.text;
    return value.type === "number" ? value.amount.value : isoDate(value.parts, withTime);
  });
  const integer = values.every((value) => typeof value !== "number" || Number.isInteger(value));
  const type: Affinity = kind === "number" ? (integer ? "INTEGER" : "REAL") : "TEXT";
  return { type, values };
}

function bookTables(book: Book, base: string, locale: string) {
  const hints: ColumnHints = { decimal: decimalOf(locale), dayFirst: dayFirst(locale) };
  const taken = new Set<string>();
  const tables: ImportTable[] = [];
  book.sheets.forEach((sheet, index) => {
    const [head, ...body] = sheet.rows;
    if (!head) return;
    const width = widthOf(sheet.rows);
    const header = Array.from({ length: width }, (_, column) => {
      const cell = head[column];
      if (!cell || cell.type === "formula") return "";
      if (cell.type === "number") return plainNumber(cell.value);
      return String(cell.value);
    });
    const columns = Array.from({ length: width }, (_, column) =>
      bookColumn(
        body.map((row) => entryOf(row[column] ?? null)),
        hints,
        book.date1904,
      ),
    );
    const name = uniqueName(book.sheets.length === 1 ? base : sanitizeIdentifier(sheet.name, `${base}_${index + 1}`), taken);
    tables.push({
      name,
      columns: columnNames(header, width).map((column, position) => ({ name: column, type: columns[position].type })),
      rows: body.map((_, row) => columns.map((column) => column.values[row])),
    });
  });
  return tables;
}

export function readImport(bytes: Uint8Array, fileName: string, locale: string): ImportTable[] | { problem: ImportProblem } {
  const base = sanitizeIdentifier(fileName.replace(/\.[^.]+$/, ""), "datos");
  const kind = sniffTableFile(bytes, fileName);
  if (kind === "legacy" || kind === "protected" || kind === "unsupported") return { problem: kind };
  if (kind === "text") {
    const table = csvTable(bytes, base, locale);
    return table ? [table] : { problem: "unreadable" };
  }
  let book: Book;
  try {
    book = readWorkbook(bytes);
  } catch {
    return { problem: "unreadable" };
  }
  if (book.sheets.length === 0) return { problem: "unsupported" };
  const tables = bookTables(book, base, locale);
  return tables.length > 0 ? tables : { problem: "unreadable" };
}

export type SqlErrorKind =
  | "noTable"
  | "noColumn"
  | "syntax"
  | "incomplete"
  | "token"
  | "ambiguous"
  | "noFunction"
  | "arguments"
  | "aggregate"
  | "unique"
  | "notNull"
  | "foreignKey"
  | "check"
  | "tableExists"
  | "columnCount"
  | "valuesCount"
  | "duplicateColumn"
  | "mismatch"
  | "nestedTransaction"
  | "noTransaction"
  | "subselect"
  | "compound"
  | "notDatabase"
  | "malformed";

const sqlErrors: [SqlErrorKind, RegExp][] = [
  ["noTable", /^no such table: (.+)$/],
  ["noColumn", /^no such column: (.+)$/],
  ["syntax", /^near "([\s\S]*)": syntax error$/],
  ["incomplete", /^incomplete input$/],
  ["token", /^unrecognized token: "([\s\S]*)"$/],
  ["ambiguous", /^ambiguous column name: (.+)$/],
  ["noFunction", /^no such function: (.+)$/],
  ["arguments", /^wrong number of arguments to function (.+)\(\)$/],
  ["aggregate", /^misuse of (?:aggregate|window) function:? ?(.+)\(\)$/],
  ["unique", /^UNIQUE constraint failed: (.+)$/],
  ["notNull", /^NOT NULL constraint failed: (.+)$/],
  ["foreignKey", /^FOREIGN KEY constraint failed$/],
  ["check", /^CHECK constraint failed: (.+)$/],
  ["tableExists", /^table (.+) already exists$/],
  ["columnCount", /^table (.+) has (\d+) columns but (\d+) values were supplied$/],
  ["valuesCount", /^(\d+) values for (\d+) columns$/],
  ["duplicateColumn", /^duplicate column name: (.+)$/],
  ["mismatch", /^datatype mismatch$/],
  ["nestedTransaction", /^cannot start a transaction within a transaction$/],
  ["noTransaction", /^cannot (?:commit|rollback) - no transaction is active$/],
  ["subselect", /^sub-select returns (\d+) columns - expected 1$/],
  ["compound", /^SELECTs to the left and right of (.+) do not have the same number of result columns$/],
  ["notDatabase", /^file is not a database$/],
  ["malformed", /^database disk image is malformed$/],
];

export type SqlError = { kind: SqlErrorKind; parts: string[] } | null;

export function explainSqlError(message: string): SqlError {
  const text = message.trim();
  for (const [kind, pattern] of sqlErrors) {
    const match = pattern.exec(text);
    if (match) return { kind, parts: match.slice(1) };
  }
  return null;
}

export function resultToCsv(result: ResultRows): string {
  return writeCsv([result.columns, ...result.rows.map((row) => row.map((value) => (value === null ? "" : String(value))))], ",", true);
}

export function resultToJson(result: ResultRows): string {
  const taken = new Set<string>();
  const keys = result.columns.map((column) => uniqueName(column, taken));
  return JSON.stringify(
    result.rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? null]))),
    null,
    2,
  );
}

function isoColumn(rows: readonly SqlValue[][], column: number) {
  let seen = false;
  let time = false;
  for (const row of rows) {
    const value = row[column];
    if (value === null || value === undefined) continue;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(value)) return null;
    const parts = parseDate(value, true);
    if (!parts) return null;
    seen = true;
    time ||= parts.time;
  }
  return seen ? { time } : null;
}

export function resultToXlsx(result: ResultRows, sheetName = "Resultado"): Uint8Array {
  const dates = result.columns.map((_, column) => isoColumn(result.rows, column));
  const rows = result.rows.map((row) =>
    row.map((value, column): Cell => {
      const date = dates[column];
      if (value === null) return undefined;
      if (!date || typeof value !== "string") return value;
      const parts = parseDate(value, true);
      return parts ? { value: serialOf(parts), format: date.time ? "yyyy-mm-dd hh:mm:ss" : "yyyy-mm-dd" } : value;
    }),
  );
  return writeXlsx([
    {
      name: sheetName,
      columns: result.columns.map((header) => ({ header, kind: "text", width: Math.min(40, Math.max(12, header.length + 4)) })),
      rows,
    },
  ]);
}
