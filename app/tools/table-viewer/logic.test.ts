import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readWorkbook, readXlsx, writeXlsx } from "~/lib/xlsx";
import {
  csvDelimiter,
  exportTableCsv,
  exportTableJson,
  exportTableXlsx,
  filterRows,
  parseTableBytes,
  type SortState,
  splitHeader,
  sortRows,
  type TableData,
  typeColumns,
} from "./logic";

const booleans = { true: "VERDADERO", false: "FALSO" };

function open(bytes: Uint8Array, name: string, locale: string) {
  const data = parseTableBytes(bytes, name, { locale, booleans });
  if ("problem" in data) throw new Error(data.problem);
  return data;
}

function view(data: TableData, locale: string, options: { query?: string; sort?: NonNullable<SortState>; dedupe?: boolean } = {}) {
  const { headers, body } = splitHeader(data.sheets[0].rows, true, (index) => `Columna ${index}`);
  const typing = typeColumns(data, body, headers.length, locale);
  const filtered = filterRows({ body, query: options.query ?? "", dedupe: options.dedupe ?? false, dropEmpty: true });
  const rows = options.sort ? sortRows(filtered.rows, options.sort, typing) : filtered.rows;
  return { headers, rows, removedDupes: filtered.removedDupes, typing };
}

const gastos = strToU8(
  [
    "sep=;",
    "Fecha;Descripción;Monto",
    "15/03/2026;Señal de cable año 2026;1.234,56",
    "02/03/2026;Compra en Panadería Ñuñoa;999,00",
    "01/03/2026;Pago a José Peña;S/ 50,00",
    "01/03/2026;Pago a José Peña;S/ 50,00",
    " ; ; ",
    "20/02/2026;Reembolso;-12,50",
    "05/01/2026;Café;8,90",
    "13/01/2026;Ajuste;-",
  ].join("\r\n"),
);

describe("opening files", () => {
  it("round-trips multi-sheet XLSX files without external dependencies", () => {
    const bytes = writeXlsx([
      {
        name: "Ventas",
        columns: [
          { header: "Cliente", kind: "text", width: 20 },
          { header: "Monto", kind: "money", width: 14 },
        ],
        rows: [
          ["Acme & Co", 1250],
          ["Beta", 900],
        ],
      },
      { name: "Resumen", columns: [{ header: "Total", kind: "number", width: 12 }], rows: [[2150]] },
    ]);
    const parsed = readXlsx(bytes);
    expect(parsed.map((sheet) => sheet.name)).toEqual(["Ventas", "Resumen"]);
    expect(parsed[0].rows).toEqual([
      ["Cliente", "Monto"],
      ["Acme & Co", "1250"],
      ["Beta", "900"],
    ]);
  });

  it("shows Excel dates, percents and currency the way the workbook formats them", () => {
    const bytes = writeXlsx([
      {
        name: "Ventas 2026",
        columns: ["Fecha", "Cliente", "Monto", "Margen"].map((header) => ({ header, kind: "text" as const, width: 12 })),
        rows: [
          [{ value: 46096, format: "dd/mm/yyyy" }, "Ñandú SAC", { value: 1234.56, format: '"S/" #,##0.00' }, { value: 0.153, format: "0.0%" }],
          [{ value: 46024, format: "dd/mm/yyyy" }, "José Peña", { value: 999, format: '"S/" #,##0.00' }, { value: 0.2, format: "0.0%" }],
          [{ value: 46022, format: "dd/mm/yyyy" }, "Ángela Ruiz", { value: 0.30000000000000004, format: '"S/" #,##0.00' }, { value: 0.05, format: "0.0%" }],
        ],
      },
    ]);
    const data = open(bytes, "ventas.xlsx", "es-AR");
    expect(data.sheets[0].rows.slice(1)).toEqual([
      ["15/03/2026", "Ñandú SAC", "S/ 1.234,56", "15,3%"],
      ["02/01/2026", "José Peña", "S/ 999,00", "20,0%"],
      ["31/12/2025", "Ángela Ruiz", "S/ 0,30", "5,0%"],
    ]);
    const { rows, typing } = view(data, "es-AR", { sort: { column: 0, direction: "asc" } });
    expect(rows.map((row) => row[1])).toEqual(["Ángela Ruiz", "José Peña", "Ñandú SAC"]);
    expect(typing.numeric).toEqual([true, false, true, true]);
    expect(open(bytes, "ventas.xlsx", "es-PE").sheets[0].rows[1]).toEqual(["15/03/2026", "Ñandú SAC", "S/ 1,234.56", "15.3%"]);
  });

  it("explains files it cannot open instead of showing garbage", () => {
    const ole = new Uint8Array(4096);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const read = (bytes: Uint8Array, name: string) => parseTableBytes(bytes, name, { locale: "es-PE", booleans });
    expect(read(ole, "reporte.xls")).toEqual({ problem: "legacy" });
    const locked = ole.slice();
    locked.set(Array.from("EncryptedPackage").flatMap((char) => [char.charCodeAt(0), 0]), 1024);
    expect(read(locked, "clave.xlsx")).toEqual({ problem: "protected" });
    expect(read(strToU8('<html><body><table><tr><td>1</td></tr></table></body></html>'), "banco.xls")).toEqual({ problem: "legacy" });
    expect(read(zipSync({ "content.xml": strToU8("<office:document/>") }), "hoja.ods")).toEqual({ problem: "unsupported" });
    expect(read(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0, 1, 2, 3]), "datos.csv")).toEqual({ problem: "unsupported" });
    expect(read(strToU8(" \n \n"), "vacio.csv")).toEqual({ problem: "unreadable" });
  });
});

describe("working with CSV rows", () => {
  it("skips Excel's sep= line and sorts amounts by value with blanks last", () => {
    const data = open(gastos, "gastos.csv", "es-AR");
    expect(data.delimiter).toBe(";");
    const ascending = view(data, "es-AR", { sort: { column: 2, direction: "asc" } });
    expect(ascending.headers).toEqual(["Fecha", "Descripción", "Monto"]);
    expect(ascending.rows.map((row) => row[2])).toEqual(["-12,50", "8,90", "S/ 50,00", "S/ 50,00", "999,00", "1.234,56", "-"]);
    const descending = view(data, "es-AR", { sort: { column: 2, direction: "desc" } });
    expect(descending.rows.map((row) => row[2])).toEqual(["1.234,56", "999,00", "S/ 50,00", "S/ 50,00", "8,90", "-12,50", "-"]);
    expect(ascending.typing.numeric).toEqual([true, false, true]);
  });

  it("sorts dates by day, not by text", () => {
    const data = open(gastos, "gastos.csv", "es-PE");
    const { rows } = view(data, "es-PE", { sort: { column: 0, direction: "desc" }, dedupe: true });
    expect(rows.map((row) => row[0])).toEqual(["15/03/2026", "02/03/2026", "01/03/2026", "20/02/2026", "13/01/2026", "05/01/2026"]);
  });

  it("puts numbers before text in mixed columns, in both directions", () => {
    const data = open(strToU8("Código,Nota\n10,a\nB-2,b\n9,c\n,d\nA-1,e\n"), "codigos.csv", "es-PE");
    expect(view(data, "es-PE", { sort: { column: 0, direction: "asc" } }).rows.map((row) => row[1])).toEqual(["c", "a", "e", "b", "d"]);
    expect(view(data, "es-PE", { sort: { column: 0, direction: "desc" } }).rows.map((row) => row[1])).toEqual(["b", "e", "a", "c", "d"]);
  });

  it("finds rows ignoring accents and case, both ways", () => {
    const data = open(gastos, "gastos.csv", "es-PE");
    expect(view(data, "es-PE", { query: "jose" }).rows).toHaveLength(2);
    expect(view(data, "es-PE", { query: "JOSÉ peña" }).rows).toHaveLength(2);
    expect(view(data, "es-PE", { query: "nunoa" }).rows.map((row) => row[1])).toEqual(["Compra en Panadería Ñuñoa"]);
    expect(view(data, "es-PE", { query: "Señal ano" }).rows).toHaveLength(1);
    expect(view(data, "es-PE", { query: "pago reembolso" }).rows).toHaveLength(0);
  });

  it("removes duplicates and counts them", () => {
    const { rows, removedDupes } = view(open(gastos, "gastos.csv", "es-PE"), "es-PE", { dedupe: true });
    expect(removedDupes).toBe(1);
    expect(rows).toHaveLength(6);
  });
});

describe("exporting", () => {
  it("writes Excel numbers as numbers and dates as dates", async () => {
    const data = open(gastos, "gastos.csv", "es-AR");
    const { headers, rows, typing } = view(data, "es-AR");
    const blob = exportTableXlsx("gastos", headers, rows, typing.valueAt);
    const [sheet] = readWorkbook(new Uint8Array(await blob.arrayBuffer())).sheets;
    expect(sheet.rows[1]).toEqual([
      { type: "number", value: 46096, format: "dd/mm/yyyy", raw: "46096" },
      { type: "text", value: "Señal de cable año 2026" },
      { type: "number", value: 1234.56, format: "#,##0.00", raw: "1234.56" },
    ]);
    expect(sheet.rows[3][2]).toEqual({ type: "number", value: 50, format: '"S/ "#,##0.00', raw: "50" });
    expect(sheet.rows[7]).toEqual([
      { type: "number", value: 46035, format: "dd/mm/yyyy", raw: "46035" },
      { type: "text", value: "Ajuste" },
      { type: "text", value: "-" },
    ]);
  });

  it("keeps the workbook's own formats when exporting an Excel file again", async () => {
    const bytes = writeXlsx([
      {
        name: "Ventas",
        columns: ["Fecha", "Margen"].map((header) => ({ header, kind: "text" as const, width: 12 })),
        rows: [[{ value: 46096, format: "dd/mm/yyyy" }, { value: 0.153, format: "0.0%" }]],
      },
    ]);
    const data = open(bytes, "ventas.xlsx", "es-AR");
    const { headers, rows, typing } = view(data, "es-AR");
    const again = readWorkbook(new Uint8Array(await exportTableXlsx("Ventas", headers, rows, typing.valueAt).arrayBuffer()));
    expect(again.sheets[0].rows[1]).toEqual([
      { type: "number", value: 46096, format: "dd/mm/yyyy", raw: "46096" },
      { type: "number", value: 0.153, format: "0.0%", raw: "0.153" },
    ]);
    expect(JSON.parse(await exportTableJson(headers, rows, typing.valueAt).text())).toEqual([{ Fecha: "2026-03-15", Margen: 0.153 }]);
  });

  it("writes CSV with the chosen separator and JSON with real numbers", async () => {
    const data = open(gastos, "gastos.csv", "es-AR");
    const { headers, rows, typing } = view(data, "es-AR");
    expect(csvDelimiter("es-AR")).toBe(";");
    expect(csvDelimiter("es-PE")).toBe(",");
    const text = async (blob: Blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      return new TextDecoder().decode(bytes);
    };
    const semicolon = await text(exportTableCsv(headers, rows.slice(0, 1), ";"));
    expect(semicolon).toBe("Fecha;Descripción;Monto\r\n15/03/2026;Señal de cable año 2026;1.234,56");
    const comma = await text(exportTableCsv(headers, rows.slice(0, 1), ","));
    expect(comma).toBe('Fecha,Descripción,Monto\r\n15/03/2026,Señal de cable año 2026,"1.234,56"');
    const json = JSON.parse(await exportTableJson(headers, rows, typing.valueAt).text());
    expect(json[0]).toEqual({ Fecha: "2026-03-15", Descripción: "Señal de cable año 2026", Monto: 1234.56 });
    expect(json[2]).toEqual({ Fecha: "2026-03-01", Descripción: "Pago a José Peña", Monto: 50 });
    expect(json[6]).toEqual({ Fecha: "2026-01-13", Descripción: "Ajuste", Monto: "-" });
  });

  it("keeps every column in JSON when headers repeat", async () => {
    const json = JSON.parse(await exportTableJson(["Monto", "Monto"], [["1", "2"]], () => null).text());
    expect(json).toEqual([{ Monto: "1", "Monto 2": "2" }]);
  });
});
