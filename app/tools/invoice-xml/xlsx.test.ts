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

function invoicesOf(name: string): Invoice[] {
  return readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder)))).map(({ result }) => {
    if (result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
    return result.invoice;
  });
}

function invoiceOf(name: string): Invoice {
  return invoicesOf(name)[0];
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

  function table(sheet: ReturnType<typeof workbook>["sheets"][number]) {
    const headers: string[] = [];
    for (let index = 0; sheet.cells.has(`${columnName(index)}1`); index += 1) {
      headers.push(String(sheet.cells.get(`${columnName(index)}1`)?.value));
    }
    const row = (sheetRow: number) =>
      Object.fromEntries(
        headers.flatMap((header, index) => {
          const value = sheet.cells.get(`${columnName(index)}${sheetRow}`)?.value;
          return value === undefined ? [] : [[header, value]];
        }),
      );
    const cell = (header: string, sheetRow: number) => sheet.cells.get(`${columnName(headers.indexOf(header))}${sheetRow}`);
    return { headers, row, cell };
  }

  it("puts one row per document and one row per item", () => {
    const [documents, lines] = workbook(writeXlsx(invoiceSheets(sources, "es", "es"))).sheets;
    expect(documents.name).toBe("Comprobantes");
    expect(lines.name).toBe("Detalle");
    expect(documents.rows).toBe(1 + names.length);
    expect(lines.rows).toBe(1 + sources.reduce((count, source) => count + source.invoice.lines.length, 0));
    expect(documents.cells.get("A1")).toEqual({ type: "text", value: "Archivo", style: "1" });
    expect(table(documents).headers).toEqual([
      "Archivo",
      "País",
      "Tipo",
      "Número",
      "Fecha de emisión",
      "Vencimiento",
      "Emisor",
      "Documento del emisor",
      "Cliente",
      "Documento del cliente",
      "Moneda",
      "Subtotal",
      "Descuentos",
      "Monto gravado",
      "Monto exonerado",
      "IGV 18 %",
      "ICBPER",
      "IVA 16 %",
      "IVA 5 %",
      "IVA 19 %",
      "Retención IVA 15 %",
      "Retención Renta 2,5 %",
      "Impuestos",
      "Retenciones",
      "Total",
      "Forma de pago",
      "Medio de pago",
      "Método de pago",
      "Uso del CFDI",
      "UUID, CUFE o CUDE",
    ]);
  });

  it("writes amounts, dates, each tax and identifiers in the right cells", () => {
    const [documents, lines] = workbook(writeXlsx(invoiceSheets(sources, "es", "es"))).sheets;
    const { row, cell } = table(documents);
    expect(row(2)).toEqual({
      Archivo: "pe-factura.xml",
      País: "Perú",
      Tipo: "Factura",
      Número: "F001-00000482",
      "Fecha de emisión": 46344,
      Vencimiento: 46374,
      Emisor: "COMERCIALIZADORA ANDINA DEL SUR S.A.C.",
      "Documento del emisor": "20987654326",
      Cliente: "DISTRIBUIDORA PACÍFICO NORTE E.I.R.L.",
      "Documento del cliente": "20991234561",
      Moneda: "PEN",
      Subtotal: 2320,
      "Monto gravado": 2320,
      "IGV 18 %": 417.6,
      Impuestos: 417.6,
      Total: 2737.6,
      "Forma de pago": "Crédito",
    });
    expect(row(3)).toMatchObject({ "Monto gravado": 8.64, "Monto exonerado": 14.7, "IGV 18 %": 1.56, ICBPER: 1, Total: 25.9 });
    expect(row(4)).toMatchObject({
      Descuentos: 625,
      "IVA 16 %": 1900,
      "Medio de pago": "Transferencia electrónica de fondos (03)",
      "Método de pago": "Pago en una sola exhibición (PUE)",
      "Uso del CFDI": "Gastos en general (G03)",
    });
    expect(row(5)).toEqual({
      Archivo: "mx-pago-40.xml",
      País: "México",
      Tipo: "Recibo de pago",
      Número: "P-88",
      "Fecha de emisión": 46357,
      Emisor: "COMERCIALIZADORA VALLE MEXICANO",
      "Documento del emisor": "CVM210315KA7",
      Cliente: "PAPELERIA Y SUMINISTROS DEL FRESNO",
      "Documento del cliente": "PSF190722QXA",
      Moneda: "MXN",
      Total: 8120,
      "Uso del CFDI": "CP01",
      "UUID, CUFE o CUDE": "7F49C1E8-3C6D-4373-83A2-602C3D68680A",
    });
    expect(row(7)).toMatchObject({
      Subtotal: 2553500,
      "IVA 5 %": 58800,
      "IVA 19 %": 261725,
      "Retención IVA 15 %": 48078.75,
      "Retención Renta 2,5 %": 63837.5,
      Impuestos: 320525,
      Retenciones: 111916.25,
      Total: 2874025,
      "UUID, CUFE o CUDE": "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31",
    });
    expect(cell("Fecha de emisión", 2)?.style).toBe("3");
    expect(cell("Total", 2)?.style).toBe("2");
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

  it("adds what SUNAT answered, the exchange rate and the amended document only when some document has them", () => {
    const factura = invoiceOf("pe-factura.xml");
    const credit = invoiceOf("pe-nota-credito.xml");
    const dollars = { ...factura, currency: "USD", exchangeRate: 3.756 };
    const receipt = { authority: "SUNAT" as const, reference: "F001-00000482", status: "accepted" as const };
    const [documents] = workbook(
      writeXlsx(
        invoiceSheets(
          [
            { file: "a.xml", invoice: dollars, receipt },
            { file: "b.xml", invoice: credit },
          ],
          "es",
          "es",
        ),
      ),
    ).sheets;
    const { headers, row } = table(documents);
    expect(headers).toContain("Tipo de cambio");
    expect(headers).not.toContain("Uso del CFDI");
    expect(row(2)).toMatchObject({ "Tipo de cambio": 3.756, Estado: "Aceptada por SUNAT" });
    expect(row(3)).toMatchObject({ "Documento relacionado": "F001-00000482" });
    expect(row(3).Estado).toBeUndefined();
  });

  it("lists NF-e, DTE and SRI documents with the taxes each country uses", () => {
    const files = ["br-nfe-proc.xml", "cl-envio-dte.xml", "ec-autorizacion-factura.xml"];
    const mixed = files.flatMap((file) => invoicesOf(file).map((invoice) => ({ file, invoice })));
    const [documents, lines] = workbook(writeXlsx(invoiceSheets(mixed, "es", "es"))).sheets;
    const { headers, row } = table(documents);
    expect(headers).toEqual([
      "Archivo",
      "País",
      "Tipo",
      "Número",
      "Fecha de emisión",
      "Vencimiento",
      "Emisor",
      "Documento del emisor",
      "Cliente",
      "Documento del cliente",
      "Moneda",
      "Subtotal",
      "Descuentos",
      "Flete",
      "Monto gravado",
      "Monto gravado 15 %",
      "Monto gravado 0 %",
      "IVA exento",
      "IPI 10 %",
      "IVA 19 %",
      "Impuesto Art. 42 letra a) bebidas analcohólicas 10 %",
      "IVA 15 %",
      "ICMS 12 % incluido",
      "PIS incluido",
      "COFINS incluido",
      "Impuestos",
      "Retenciones",
      "Total",
      "Forma de pago",
      "Medio de pago",
      "Clave de acceso",
    ]);
    expect(row(2)).toEqual({
      Archivo: "br-nfe-proc.xml",
      País: "Brasil",
      Tipo: "NF-e",
      Número: "4821",
      "Fecha de emisión": 46344,
      Emisor: "SUPORTES SERRA AZUL INDUSTRIA E COMERCIO LTDA",
      "Documento del emisor": "41.827.365/0001-71",
      Cliente: "DISTRIBUIDORA HORIZONTE DE FERRAGENS LTDA",
      "Documento del cliente": "29.648.153/0001-21",
      Moneda: "BRL",
      Subtotal: 5800,
      Descuentos: 185,
      Flete: 150,
      "IPI 10 %": 360.5,
      "ICMS 12 % incluido": 691.8,
      "PIS incluido": 81.23,
      "COFINS incluido": 374.16,
      Impuestos: 360.5,
      Total: 6125.5,
      "Forma de pago": "Crédito",
      "Medio de pago": "Boleto Bancário (15)",
      "Clave de acceso": "35261141827365000171550010000048211730159485",
    });
    expect(row(3)).toMatchObject({
      Archivo: "cl-envio-dte.xml",
      Tipo: "Factura Electrónica",
      Número: "1043",
      Vencimiento: 46374,
      "Monto gravado": 65568,
      "IVA 19 %": 12458,
      "Impuesto Art. 42 letra a) bebidas analcohólicas 10 %": 2496,
      Impuestos: 14954,
      Total: 80522,
    });
    expect(row(4)).toMatchObject({ Archivo: "cl-envio-dte.xml", Número: "287", "IVA exento": 45000, Total: 45000, "Forma de pago": "Contado" });
    expect(row(5)).toMatchObject({
      Tipo: "Factura",
      "Monto gravado 15 %": 1080,
      "Monto gravado 0 %": 160,
      Descuentos: 60,
      "IVA 15 %": 162,
      Total: 1402,
      "Medio de pago": "Otros con utilización del sistema financiero (20)",
      "Clave de acceso": "1811202601099187364300120010020000073154821037510",
    });
    expect(lines.rows).toBe(1 + mixed.reduce((count, source) => count + source.invoice.lines.length, 0));
  });

  it("names the payment column the way the only country in the file does", () => {
    const headersOf = (files: string[]) =>
      table(workbook(writeXlsx(invoiceSheets(files.map((file) => ({ file, invoice: invoiceOf(file) })), "es", "es"))).sheets[0]).headers;
    expect(headersOf(["ec-autorizacion-factura.xml", "ec-nota-debito.xml"])).toContain("Forma de pago");
    expect(headersOf(["ec-autorizacion-factura.xml", "ec-nota-debito.xml"])).not.toContain("Medio de pago");
    expect(headersOf(["br-nfe-proc.xml", "br-nfce.xml"])).toContain("Medio de pago");
    expect(headersOf(["br-nfe-proc.xml", "ec-autorizacion-factura.xml"])).toContain("Medio de pago");
  });

  it("adds the SBS rate, its date and the total in soles when they are known", () => {
    const factura = invoiceOf("pe-factura.xml");
    const dollars = { ...factura, currency: "USD" };
    const [documents] = workbook(
      writeXlsx(
        invoiceSheets(
          [
            { file: "a.xml", invoice: dollars, sbs: { rate: 3.478, published: "2026-12-05" } },
            { file: "b.xml", invoice: factura },
          ],
          "es",
          "es",
        ),
      ),
    ).sheets;
    const { headers, row, cell } = table(documents);
    const total = headers.indexOf("Total");
    expect(headers.slice(total, total + 4)).toEqual(["Total", "Tipo de cambio SBS", "Fecha del tipo de cambio", "Total en soles"]);
    expect(row(2)).toMatchObject({ Total: 2737.6, "Tipo de cambio SBS": 3.478, "Fecha del tipo de cambio": 46361, "Total en soles": 9521.37 });
    expect(row(3)["Tipo de cambio SBS"]).toBeUndefined();
    expect(row(3)["Total en soles"]).toBeUndefined();
    expect(cell("Fecha del tipo de cambio", 2)?.style).toBe("3");
    expect(cell("Total en soles", 2)?.style).toBe("2");
    const [plainSheet] = workbook(writeXlsx(invoiceSheets([{ file: "b.xml", invoice: factura }], "es", "es"))).sheets;
    expect(table(plainSheet).headers).not.toContain("Tipo de cambio SBS");
  });

  it("uses the reader's language for headers and labels", () => {
    const [documents] = workbook(writeXlsx(invoiceSheets(sources, "en", "en"))).sheets;
    expect(documents.name).toBe("Documents");
    expect(documents.cells.get("B2")?.value).toBe("Peru");
    expect(documents.cells.get("C2")?.value).toBe("Invoice");
    expect(table(documents).headers).toContain("IGV 18 %");
  });
});
