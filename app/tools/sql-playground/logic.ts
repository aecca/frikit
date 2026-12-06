import { decodeBytes, detectDelimiter, parseCsv, writeCsv } from "~/lib/csv";
import { isZipBytes, readXlsx, type Sheet, writeXlsx } from "~/lib/xlsx";

export type TableSchema = {
  name: string;
  columns: { name: string; type: string; pk: boolean }[];
  rowCount: number;
};

export type QueryResultSet = {
  columns: string[];
  rows: (string | number | null)[][];
  durationMs: number;
};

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

export function parseImportTable(bytes: Uint8Array, fileName: string): { tableName: string; columns: string[]; rows: string[][] }[] {
  const base = sanitizeIdentifier(fileName.replace(/\.[^.]+$/, ""), "datos");
  if (/\.xlsx$/i.test(fileName) || isZipBytes(bytes)) {
    const sheets = readXlsx(bytes);
    return sheets
      .filter((sheet) => sheet.rows.length > 0)
      .map((sheet, index) => {
        const clean = sheet.rows.filter((r) => r.some((c) => c.trim() !== ""));
        const width = clean.reduce((m, r) => Math.max(m, r.length), 0);
        const pad = (r: string[]) => (r.length < width ? [...r, ...Array<string>(width - r.length).fill("")] : r);
        const rawCols = pad(clean[0] ?? []);
        const used = new Set<string>();
        const columns = rawCols.map((c, idx) => {
          const baseCol = sanitizeIdentifier(c, `col_${idx + 1}`);
          let candidate = baseCol;
          for (let n = 2; used.has(candidate); n += 1) candidate = `${baseCol}_${n}`;
          used.add(candidate);
          return candidate;
        });
        const tableName = sheets.length === 1 ? base : sanitizeIdentifier(sheet.name, `${base}_${index + 1}`);
        return { tableName, columns, rows: clean.slice(1).map(pad) };
      });
  }
  const text = decodeBytes(bytes);
  const raw = parseCsv(text, detectDelimiter(text)).filter((r) => r.some((c) => c.trim() !== ""));
  if (raw.length === 0) return [];
  const width = raw.reduce((m, r) => Math.max(m, r.length), 0);
  const pad = (r: string[]) => (r.length < width ? [...r, ...Array<string>(width - r.length).fill("")] : r);
  const used = new Set<string>();
  const columns = pad(raw[0]).map((c, idx) => {
    const baseCol = sanitizeIdentifier(c, `col_${idx + 1}`);
    let candidate = baseCol;
    for (let n = 2; used.has(candidate); n += 1) candidate = `${baseCol}_${n}`;
    used.add(candidate);
    return candidate;
  });
  return [{ tableName: base, columns, rows: raw.slice(1).map(pad) }];
}

export function inferColumnTypes(columns: string[], rows: string[][]): ("REAL" | "TEXT")[] {
  return columns.map((_, colIdx) => {
    let checked = 0;
    let numeric = 0;
    for (const row of rows.slice(0, 100)) {
      const val = (row[colIdx] ?? "").trim();
      if (!val) continue;
      checked += 1;
      if (/^-?\d+(?:\.\d+)?$/.test(val) && !(val.length > 1 && val.startsWith("0") && !val.includes("."))) {
        numeric += 1;
      }
    }
    return checked > 0 && numeric / checked >= 0.9 ? "REAL" : "TEXT";
  });
}

export function resultToCsv(result: QueryResultSet): string {
  return writeCsv([
    result.columns,
    ...result.rows.map((row) => row.map((v) => (v === null || v === undefined ? "" : String(v)))),
  ]);
}

export function resultToJson(result: QueryResultSet): string {
  const objects = result.rows.map((row) => {
    const obj: Record<string, string | number | null> = {};
    result.columns.forEach((col, i) => {
      obj[col] = row[i] ?? null;
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

export function resultToXlsx(result: QueryResultSet, sheetName = "Resultado"): Uint8Array {
  const sheet: Sheet = {
    name: sheetName,
    columns: result.columns.map((header) => ({
      header,
      kind: "text",
      width: Math.min(40, Math.max(12, header.length + 4)),
    })),
    rows: result.rows.map((row) => row.map((v) => (v === null ? undefined : v))),
  };
  return writeXlsx([sheet]);
}
