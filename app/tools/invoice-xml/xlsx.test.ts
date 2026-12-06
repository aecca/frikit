import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readInvoiceFile } from "./logic";
import type { Invoice } from "./model";
import { invoiceSheets } from "./sheets";
import { columnName, escapeXml, type Sheet, sheetName, writeXlsx } from "~/lib/xlsx";
import { attributeOf, child, childrenOf, elementsOf, parseXml, textOf } from "./xml";

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const folder = new URL("./samples/", import.meta.url);

function invoiceOf(name: string): Invoice {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder))));
  if (entry.result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return entry.result.invoice;
}

type CellValue = { type: "number"; value: number; style?: string } | { type: "text"; value: string; style?: string };

function workbook(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  const parts = Object.fromEntries(Object.entries(files).map(([name, data]) => [name, parseXml(strFromU8(data))]));
  const sheets = childrenOf(child(parts["xl/workbook.xml"], main, "sheets"), main, "sheet").map((sheet, index) => {
    const rows = childrenOf(child(parts[`xl/worksheets/sheet${index + 1}.xml`], main, "sheetData"), main, "row");
    const cells = new Map<string, CellValue>();
    for (const row of rows) {
      for (const cell of childrenOf(row, main, "c")) {
        const reference = attributeOf(cell, "r") ?? "";
        const style = attributeOf(cell, "s");
        if (attributeOf(cell, "t") === "inlineStr") {
          cells.set(reference, { type: "text", value: textOf(child(child(cell, main, "is"), main, "t")), style });
        } else {
          cells.set(reference, { type: "number", value: Number(textOf(child(cell, main, "v"))), style });
        }
      }
    }
    return { name: attributeOf(sheet, "name"), rows: rows.length, cells };
  });
  return { files: Object.keys(files), parts, sheets };
}

describe("xlsx helpers", () => {
  it("names columns like a spreadsheet", () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  });

  it("makes sheet names valid and unique", () => {
    const taken = new Set<string>();
    expect(sheetName("Comprobantes", taken)).toBe("Comprobantes");
    expect(sheetName("comprobantes", taken)).toBe("comprobantes (2)");
    expect(sheetName("Ventas: 2026/11 [Perú]?", taken)).toBe("Ventas  2026 11  Perú");
    expect(sheetName("Un nombre de hoja que pasa de treinta y un caracteres", taken)).toBe("Un nombre de hoja que pasa de t");
    expect(sheetName("Un nombre de hoja que pasa de treinta y un caracteres", taken)).toBe("Un nombre de hoja que pasa (2)");
    expect(sheetName("''", taken)).toBe("Sheet");
  });

  it("escapes text and drops characters XML cannot hold", () => {
    expect(escapeXml('Ana & "Luis" <S.A.C.>')).toBe("Ana &amp; &quot;Luis&quot; &lt;S.A.C.&gt;");
    expect(escapeXml("a\u0000b\u0008c\td\ne￾f😀")).toBe("abc\td\nef😀");
  });
});

describe("writeXlsx", () => {
  const sheet: Sheet = {
    name: "Prueba",
    columns: [
      { header: "Texto", kind: "text", width: 20 },
      { header: "Cantidad", kind: "number", width: 10 },
      { header: "Importe", kind: "money", width: 12 },
      { header: "Fecha", kind: "date", width: 12 },
    ],
    rows: [
      ["Café & té <bio>", 3.5, 1234.5678, 46344],
      ["00012", undefined, 0, undefined],
      ["x".repeat(40000), Number.NaN, -1.25, 61],
    ],
  };

  it("writes a valid workbook package", () => {
    const book = workbook(writeXlsx([sheet, { ...sheet, name: "Prueba" }]));
    expect(book.files.sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    const overrides = childrenOf(book.parts["[Content_Types].xml"], "http://schemas.openxmlformats.org/package/2006/content-types", "Override").map(
      (override) => attributeOf(override, "PartName"),
    );
    expect(overrides).toEqual(["/xl/workbook.xml", "/xl/styles.xml", "/xl/worksheets/sheet1.xml", "/xl/worksheets/sheet2.xml"]);
    const relationships = elementsOf(book.parts["xl/_rels/workbook.xml.rels"]).map((relationship) => [
      attributeOf(relationship, "Id"),
      attributeOf(relationship, "Target"),
    ]);
    expect(relationships).toEqual([
      ["rId1", "worksheets/sheet1.xml"],
      ["rId2", "worksheets/sheet2.xml"],
      ["rId3", "styles.xml"],
    ]);
    expect(book.sheets.map((entry) => entry.name)).toEqual(["Prueba", "Prueba (2)"]);
    const styles = book.parts["xl/styles.xml"];
    const formats = childrenOf(child(styles, main, "cellXfs"), main, "xf");
    expect(attributeOf(child(styles, main, "cellXfs"), "count")).toBe(String(formats.length));
  });

  it("stores numbers as numbers and text as text", () => {
    const [first] = workbook(writeXlsx([sheet])).sheets;
    expect(first.rows).toBe(4);
    expect(first.cells.get("A1")).toEqual({ type: "text", value: "Texto", style: "1" });
    expect(first.cells.get("A2")).toEqual({ type: "text", value: "Café & té <bio>", style: undefined });
    expect(first.cells.get("B2")).toEqual({ type: "number", value: 3.5, style: undefined });
    expect(first.cells.get("C2")).toEqual({ type: "number", value: 1234.5678, style: "2" });
    expect(first.cells.get("D2")).toEqual({ type: "number", value: 46344, style: "3" });
    expect(first.cells.get("A3")).toEqual({ type: "text", value: "00012", style: undefined });
    expect(first.cells.has("B3")).toBe(false);
    expect(first.cells.get("C3")).toEqual({ type: "number", value: 0, style: "2" });
    expect(first.cells.has("D3")).toBe(false);
    const long = first.cells.get("A4");
    expect(long?.type === "text" && long.value.length).toBe(32767);
    expect(first.cells.has("B4")).toBe(false);
    expect(first.cells.get("C4")).toEqual({ type: "number", value: -1.25, style: "2" });
  });
});

describe("invoiceSheets", () => {
  const names = [
    "pe-factura.xml",
    "pe-boleta.xml",
    "mx-ingreso-40.xml",
    "mx-pago-40.xml",
    "mx-traslado-40.xml",
    "co-contenedor.xml",
  ];
  const sources = names.map((file) => ({ file, invoice: invoiceOf(file) }));

  it("puts one row per document and one row per item", () => {
    const [documents, lines] = workbook(writeXlsx(invoiceSheets(sources, "es"))).sheets;
    expect(documents.name).toBe("Comprobantes");
    expect(lines.name).toBe("Detalle");
    expect(documents.rows).toBe(1 + names.length);
    expect(lines.rows).toBe(1 + sources.reduce((count, source) => count + source.invoice.lines.length, 0));
    expect(documents.cells.get("A1")).toEqual({ type: "text", value: "Archivo", style: "1" });
    expect(documents.cells.get("Q1")).toEqual({ type: "text", value: "UUID, CUFE o CUDE", style: "1" });
  });

  it("writes amounts, dates and identifiers in the right cells", () => {
    const [documents, lines] = workbook(writeXlsx(invoiceSheets(sources, "es"))).sheets;
    const row = (sheetRow: number) =>
      Array.from({ length: 17 }, (_, index) => documents.cells.get(`${columnName(index)}${sheetRow}`)?.value);
    expect(row(2)).toEqual([
      "pe-factura.xml",
      "Perú",
      "Factura",
      "F001-00000482",
      46344,
      46374,
      "COMERCIALIZADORA ANDINA DEL SUR S.A.C.",
      "20987654326",
      "DISTRIBUIDORA PACÍFICO NORTE E.I.R.L.",
      "20991234561",
      "PEN",
      2320,
      undefined,
      417.6,
      undefined,
      2737.6,
      undefined,
    ]);
    expect(row(5)).toEqual([
      "mx-pago-40.xml",
      "México",
      "Recibo de pago",
      "P-88",
      46357,
      undefined,
      "COMERCIALIZADORA VALLE MEXICANO",
      "CVM210315KA7",
      "PAPELERIA Y SUMINISTROS DEL FRESNO",
      "PSF190722QXA",
      "MXN",
      undefined,
      undefined,
      undefined,
      undefined,
      8120,
      "7F49C1E8-3C6D-4373-83A2-602C3D68680A",
    ]);
    expect(row(7).slice(11, 17)).toEqual([
      2553500,
      0,
      320525,
      111916.25,
      2874025,
      "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31",
    ]);
    expect(documents.cells.get("E2")?.style).toBe("3");
    expect(documents.cells.get("P2")?.style).toBe("2");
    const item = Array.from({ length: 12 }, (_, index) => lines.cells.get(`${columnName(index)}3`)?.value);
    expect(item).toEqual([
      "pe-factura.xml",
      "Factura",
      "F001-00000482",
      "COMERCIALIZADORA ANDINA DEL SUR S.A.C.",
      "BAT-48V",
      "BATERÍA DE TRACCIÓN 48 V PARA MONTACARGAS",
      1,
      "Unidad",
      1200,
      60,
      1140,
      "PEN",
    ]);
  });

  it("uses the reader's language for headers and labels", () => {
    const [documents] = workbook(writeXlsx(invoiceSheets(sources, "en"))).sheets;
    expect(documents.name).toBe("Documents");
    expect(documents.cells.get("B2")?.value).toBe("Peru");
    expect(documents.cells.get("C2")?.value).toBe("Invoice");
  });
});
