import { strToU8, unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { readWorkbook, writeXlsx } from "~/lib/xlsx";
import { explainSqlError, type ImportTable, isSqliteHeader, readImport, resultToCsv, resultToJson, resultToXlsx, sanitizeIdentifier } from "./logic";

const gastos = strToU8(
  [
    "Fecha;Descripción;Monto;Código",
    "15/03/2026;Señal de cable año 2026;1.234,56;0012",
    "02/03/2026;Compra en Panadería Ñuñoa;999,00;0013",
    "01/03/2026;Pago a José Peña;S/ 50,00;0014",
    "01/03/2026;Pago a José Peña;S/ 50,00;0014",
    "20/02/2026;Reembolso;-12,50;-",
    "05/01/2026;Café;8,90;0016",
  ].join("\r\n"),
);

function tables(bytes: Uint8Array, name: string, locale = "es-PE") {
  const read = readImport(bytes, name, locale);
  if ("problem" in read) throw new Error(read.problem);
  return read;
}

describe("sql-playground logic", () => {
  it("recognizes SQLite headers and makes safe identifiers", () => {
    expect(isSqliteHeader(new TextEncoder().encode("SQLite format 3\0extra"))).toBe(true);
    expect(isSqliteHeader(strToU8("not sqlite"))).toBe(false);
    expect(sanitizeIdentifier("Ventas Perú 2026!", "datos")).toBe("ventas_peru_2026");
    expect(sanitizeIdentifier("2026_ventas", "datos")).toBe("t_2026_ventas");
  });

  it("imports CSV numbers as numbers and dates as ISO text", () => {
    const [table] = tables(gastos, "Gastos marzo.csv");
    expect(table.name).toBe("gastos_marzo");
    expect(table.columns).toEqual([
      { name: "fecha", type: "TEXT" },
      { name: "descripcion", type: "TEXT" },
      { name: "monto", type: "REAL" },
      { name: "codigo", type: "TEXT" },
    ]);
    expect(table.rows[0]).toEqual(["2026-03-15", "Señal de cable año 2026", 1234.56, "0012"]);
    expect(table.rows[2]).toEqual(["2026-03-01", "Pago a José Peña", 50, "0014"]);
    expect(table.rows[4]).toEqual(["2026-02-20", "Reembolso", -12.5, "-"]);
    const total = table.rows.reduce((sum, row) => sum + (row[2] as number), 0);
    expect(Math.round(total * 100) / 100).toBe(2329.96);
  });

  it("reads comma CSV with dot decimals, month-first dates and whole numbers", () => {
    const csv = strToU8("id,when,amount,note\n1,03/15/2026 2:30 PM,\"1,234.50\",\n2,12/31/2025 9:05 AM,99.9,n/a\n3,,-,x\n");
    const [table] = tables(csv, "orders.csv", "en-US");
    expect(table.columns.map((column) => column.type)).toEqual(["INTEGER", "TEXT", "REAL", "TEXT"]);
    expect(table.rows).toEqual([
      [1, "2026-03-15 14:30:00", 1234.5, null],
      [2, "2025-12-31 09:05:00", 99.9, "n/a"],
      [3, null, null, "x"],
    ]);
  });

  it("imports Excel dates, money and percents with their real values", () => {
    const bytes = writeXlsx([
      {
        name: "Ventas 2026",
        columns: ["Fecha", "Cliente", "Monto", "Margen", "Importe texto", "Hora"].map((header) => ({ header, kind: "text" as const, width: 12 })),
        rows: [
          [
            { value: 46096, format: "dd/mm/yyyy" },
            "Ñandú SAC",
            { value: 1234.56, format: '"S/" #,##0.00' },
            { value: 0.153, format: "0.0%" },
            "1.234,56",
            { value: 0.6041666666666666, format: "h:mm" },
          ],
          [
            { value: 46024.5, format: "dd/mm/yyyy hh:mm" },
            "José Peña",
            { value: 999, format: '"S/" #,##0.00' },
            { value: 0.2, format: "0.0%" },
            "-",
            { value: 0.25, format: "h:mm" },
          ],
        ],
      },
      { name: "Vacía", columns: [], rows: [] },
    ]);
    const [table, ...rest] = tables(bytes, "ventas.xlsx", "es-AR");
    expect(rest).toHaveLength(0);
    expect(table.name).toBe("ventas_2026");
    expect(table.columns).toEqual([
      { name: "fecha", type: "TEXT" },
      { name: "cliente", type: "TEXT" },
      { name: "monto", type: "REAL" },
      { name: "margen", type: "REAL" },
      { name: "importe_texto", type: "REAL" },
      { name: "hora", type: "TEXT" },
    ]);
    expect(table.rows).toEqual([
      ["2026-03-15 00:00:00", "Ñandú SAC", 1234.56, 0.153, 1234.56, "14:30:00"],
      ["2026-01-02 12:00:00", "José Peña", 999, 0.2, null, "06:00:00"],
    ]);
  });

  it("keeps sheet table names apart", () => {
    const sheet = (name: string) => ({ name, columns: [{ header: "A", kind: "text" as const, width: 8 }], rows: [["x"]] });
    const read = tables(writeXlsx([sheet("Hoja 1"), sheet("Hoja_1")]), "libro.xlsx");
    expect(read.map((table: ImportTable) => table.name)).toEqual(["hoja_1", "hoja_1_2"]);
  });

  it("explains files it cannot import", () => {
    const ole = new Uint8Array(2048);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(readImport(ole, "viejo.xls", "es-PE")).toEqual({ problem: "legacy" });
    expect(readImport(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0, 0, 1]), "datos.csv", "es-PE")).toEqual({ problem: "unsupported" });
    expect(readImport(strToU8(" \r\n "), "vacio.csv", "es-PE")).toEqual({ problem: "unreadable" });
  });

  it("recognizes common SQLite errors and keeps their details", () => {
    expect(explainSqlError("no such table: ventas")).toEqual({ kind: "noTable", parts: ["ventas"] });
    expect(explainSqlError('near "SELEC": syntax error')).toEqual({ kind: "syntax", parts: ["SELEC"] });
    expect(explainSqlError("misuse of aggregate function sum()")).toEqual({ kind: "aggregate", parts: ["sum"] });
    expect(explainSqlError("table t has 4 columns but 2 values were supplied")).toEqual({ kind: "columnCount", parts: ["t", "4", "2"] });
    expect(explainSqlError("UNIQUE constraint failed: t.nombre")).toEqual({ kind: "unique", parts: ["t.nombre"] });
    expect(explainSqlError("SELECTs to the left and right of UNION do not have the same number of result columns")).toEqual({
      kind: "compound",
      parts: ["UNION"],
    });
    expect(explainSqlError("file is not a database")).toEqual({ kind: "notDatabase", parts: [] });
    expect(explainSqlError("something new")).toBeNull();
  });

  it("exports results with dates as Excel dates and every column in JSON", () => {
    const result = {
      columns: ["fecha", "pais", "total", "total"],
      rows: [
        ["2026-03-15", "PE", 1370, 1],
        ["2026-01-02", "MX", 1990.5, null],
      ],
    };
    expect(resultToCsv(result)).toBe("\u{feff}fecha,pais,total,total\r\n2026-03-15,PE,1370,1\r\n2026-01-02,MX,1990.5,");
    expect(JSON.parse(resultToJson(result))).toEqual([
      { fecha: "2026-03-15", pais: "PE", total: 1370, total_2: 1 },
      { fecha: "2026-01-02", pais: "MX", total: 1990.5, total_2: null },
    ]);
    const bytes = resultToXlsx(result);
    const [sheet] = readWorkbook(bytes).sheets;
    expect(sheet.rows[1]).toEqual([
      { type: "number", value: 46096, format: "yyyy-mm-dd", raw: "46096" },
      { type: "text", value: "PE" },
      { type: "number", value: 1370, format: "General", raw: "1370" },
      { type: "number", value: 1, format: "General", raw: "1" },
    ]);
    expect(strFromU8(unzipSync(bytes)["xl/styles.xml"])).toContain('formatCode="yyyy-mm-dd"');
  });
});
