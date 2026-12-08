import { strFromU8, unzipSync } from "fflate";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { readLayout } from "~/lib/mupdf/layout";
import { findTables, headersOf } from "~/lib/pdf-tables/find";
import { readXlsx } from "~/lib/xlsx";
import { previewRows, tableCsv, tableTsv, workbook } from "./logic";

type Painter = {
  text: (text: string, x: number, y: number, options?: { bold?: boolean; size?: number; right?: boolean; center?: boolean; mono?: boolean }) => void;
  rule: (x0: number, y0: number, x1: number, y1: number) => void;
  picture: () => void;
};

type Cells = [string, number, boolean?][];

const height = 842;
const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const names = { table: (number: number) => `Tabla ${number}`, all: "Tablas", column: (number: number) => `Columna ${number}` };

async function build(...pages: ((paint: Painter) => void)[]) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const mono = await document.embedFont(StandardFonts.Courier);
  const image = await document.embedPng(pixel);
  for (const draw of pages) {
    const page = document.addPage([595, height]);
    draw({
      text(text, x, y, options = {}) {
        const font = options.mono ? mono : options.bold ? bold : regular;
        const size = options.size ?? 9;
        const width = font.widthOfTextAtSize(text, size);
        page.drawText(text, { x: options.right ? x - width : options.center ? x - width / 2 : x, y: height - y, size, font });
      },
      rule(x0, y0, x1, y1) {
        page.drawLine({ start: { x: x0, y: height - y0 }, end: { x: x1, y: height - y1 }, thickness: 0.6, color: rgb(0.3, 0.3, 0.3) });
      },
      picture() {
        page.drawImage(image, { x: 0, y: 0, width: 595, height });
      },
    });
  }
  return document.save();
}

function row(paint: Painter, y: number, cells: Cells, bold = false) {
  for (const [text, x, right] of cells) if (text) paint.text(text, x, y, { bold, right });
}

async function tablesOf(bytes: Uint8Array, locale = "es-PE") {
  return findTables(await readLayout(bytes), locale, undefined, async () => {});
}

function day(year: number, month: number, date: number) {
  return Math.round((Date.UTC(year, month - 1, date) - Date.UTC(1899, 11, 30)) / 86400000);
}

function statement() {
  return build((paint) => {
    paint.text("Banco del Pacífico", 50, 60, { bold: true, size: 18 });
    paint.text("Av. Larco 1234, Miraflores, Lima", 50, 78);
    paint.text("Cliente: Inversiones Sol S.A.C.", 50, 96);
    paint.text("RUC: 20512345678", 300, 96);
    row(paint, 130, [["Fecha", 50], ["Descripción", 120], ["Cargo", 400, true], ["Abono", 470, true], ["Saldo", 545, true]], true);
    row(paint, 148, [["02/01/2026", 50], ["Saldo inicial", 120], ["US$ 10,000.00", 545, true]]);
    row(paint, 162, [["05/01/2026", 50], ["Pago a proveedor Distribuidora", 120], ["(1,250.00)", 400, true], ["8,750.00", 545, true]]);
    row(paint, 173, [["Norte S.A.C. factura F001-0099", 120]]);
    row(paint, 190, [["10/01/2026", 50], ["Depósito en efectivo", 120], ["3,500.50", 470, true], ["12,250.50", 545, true]]);
    row(paint, 204, [["15/01/2026", 50], ["Comisión de mantenimiento", 120], ["(25.00)", 400, true], ["12,225.50", 545, true]]);
    row(paint, 218, [["31/01/2026", 50], ["Intereses", 120], ["4.75", 470, true], ["12,230.25", 545, true]]);
    paint.text("Total de cargos del periodo: US$ 1,275.00. Este estado se considera conforme si no se observa en 30 días.", 50, 250);
  });
}

describe("finding tables in a PDF", () => {
  it("reads a table without lines, joins wrapped descriptions and leaves the letterhead and notes out", async () => {
    const found = await tablesOf(await statement());
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.header).toEqual(["Fecha", "Descripción", "Cargo", "Abono", "Saldo"]);
    expect(table.kinds).toEqual(["date", "text", "money", "money", "money"]);
    expect(table.rows).toEqual([
      [day(2026, 1, 2), "Saldo inicial", undefined, undefined, 10000],
      [day(2026, 1, 5), "Pago a proveedor Distribuidora Norte S.A.C. factura F001-0099", -1250, undefined, 8750],
      [day(2026, 1, 10), "Depósito en efectivo", undefined, 3500.5, 12250.5],
      [day(2026, 1, 15), "Comisión de mantenimiento", -25, undefined, 12225.5],
      [day(2026, 1, 31), "Intereses", undefined, 4.75, 12230.25],
    ]);
  });

  it("reads a ruled grid with a wrapped cell, codes with leading zeros and 1.234,56 amounts", async () => {
    const xs = [50, 120, 330, 400, 500];
    const ys = [100, 120, 152, 172, 192];
    const bytes = await build((paint) => {
      paint.text("Inventario de almacén", 50, 80, { bold: true, size: 14 });
      for (const y of ys) paint.rule(xs[0], y, xs[4], y);
      for (const x of xs) paint.rule(x, ys[0], x, ys[4]);
      row(paint, 113, [["Código", 55], ["Producto", 125], ["Stock", 395, true], ["Precio", 495, true]], true);
      row(paint, 133, [["00123", 55], ["Teclado mecánico", 125], ["2", 395, true], ["1.234,50", 495, true]]);
      row(paint, 145, [["inalámbrico", 125]]);
      row(paint, 165, [["00456", 55], ["Mouse óptico", 125], ["15", 395, true], ["89,90", 495, true]]);
      row(paint, 185, [["01789", 55], ["Monitor 27 pulgadas", 125], ["3", 395, true], ["12.000,00", 495, true]]);
    });
    const found = await tablesOf(bytes);
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.header).toEqual(["Código", "Producto", "Stock", "Precio"]);
    expect(table.kinds).toEqual(["text", "text", "number", "money"]);
    expect(table.rows).toEqual([
      ["00123", "Teclado mecánico inalámbrico", 2, 1234.5],
      ["00456", "Mouse óptico", 15, 89.9],
      ["01789", "Monitor 27 pulgadas", 3, 12000],
    ]);
  });

  it("keeps wrapped rows whole when the amounts sit in the middle or at the bottom of the description", async () => {
    const items = [
      ["A-001", ["Servicio de limpieza", "de oficinas y áreas", "comunes"], "1", "1,200.00"],
      ["A-002", ["Mantenimiento de", "aire acondicionado"], "3", "450.00"],
      ["A-003", ["Fumigación"], "1", "180.00"],
    ] as const;
    const sheet = (shift: (lines: number) => number) =>
      build((paint) => {
        row(paint, 100, [["Código", 50], ["Descripción", 110], ["Cant.", 330, true], ["Total", 450, true]], true);
        let y = 122;
        for (const [code, lines, quantity, total] of items) {
          lines.forEach((line, index) => paint.text(line, 110, y + index * 11));
          row(paint, y + shift(lines.length), [[code, 50], [quantity, 330, true], [total, 450, true]]);
          y += lines.length * 11 + 12;
        }
      });
    for (const shift of [(lines: number) => ((lines - 1) * 11) / 2, (lines: number) => (lines - 1) * 11]) {
      const found = await tablesOf(await sheet(shift));
      expect(found.tables).toHaveLength(1);
      expect(found.tables[0].rows).toEqual([
        ["A-001", "Servicio de limpieza de oficinas y áreas comunes", 1, 1200],
        ["A-002", "Mantenimiento de aire acondicionado", 3, 450],
        ["A-003", "Fumigación", 1, 180],
      ]);
    }
  });

  it("names the columns under a grouped header and leaves the title row of the grid out", async () => {
    const bytes = await build((paint) => {
      const xs = [50, 130, 330, 430, 530];
      for (const y of [70, 90, 106, 122, 138, 154, 170]) paint.rule(y === 106 ? 330 : 50, y, 530, y);
      for (const x of xs) paint.rule(x, x === 50 || x === 530 ? 70 : x === 430 ? 106 : 90, x, 170);
      paint.text("Movimientos de marzo", 290, 83, { center: true });
      paint.text("Fecha", 55, 110);
      paint.text("Concepto", 135, 110);
      paint.text("Importe", 430, 102, { center: true });
      row(paint, 118, [["Cargo", 425, true], ["Abono", 525, true]]);
      row(paint, 134, [["01/03/2026", 55], ["Venta", 135], ["1,500.00", 525, true]]);
      row(paint, 150, [["02/03/2026", 55], ["Compra", 135], ["820.50", 425, true]]);
      row(paint, 166, [["05/03/2026", 55], ["Alquiler", 135], ["1,200.00", 425, true]]);
    });
    const found = await tablesOf(bytes);
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.header).toEqual(["Fecha", "Concepto", "Importe Cargo", "Importe Abono"]);
    expect(table.kinds).toEqual(["date", "text", "money", "money"]);
    expect(table.rows).toEqual([
      [day(2026, 3, 1), "Venta", undefined, 1500],
      [day(2026, 3, 2), "Compra", 820.5, undefined],
      [day(2026, 3, 5), "Alquiler", 1200, undefined],
    ]);
  });

  it("keeps the currency sign of accounting formats with its amount", async () => {
    const amounts = [
      ["1,500.00", "11,500.00"],
      ["-820.50", "10,679.50"],
      ["3,150.75", "13,830.25"],
    ];
    const sheet = (sign: string, before: boolean) =>
      build((paint) => {
        row(paint, 100, [["Fecha", 55], ["Detalle", 135], ["Importe", 445, true], ["Saldo", 545, true]], true);
        amounts.forEach(([amount, balance], index) => {
          const y = 118 + index * 16;
          row(paint, y, [[`0${index + 1}/03/2026`, 55], [`Operación ${index + 1}`, 135]]);
          if (before) row(paint, y, [[sign, 360], [amount, 445, true], [sign, 460], [balance, 545, true]]);
          else row(paint, y, [[amount, 430, true], [sign, 438], [balance, 530, true], [sign, 538]]);
        });
      });
    for (const [sign, before] of [["S/", true], ["€", false]] as const) {
      const [table] = (await tablesOf(await sheet(sign, before))).tables;
      expect(table.header).toEqual(["Fecha", "Detalle", "Importe", "Saldo"]);
      expect(table.kinds).toEqual(["date", "text", "money", "money"]);
      expect(table.rows.map((cells) => cells.slice(2))).toEqual([
        [1500, 11500],
        [-820.5, 10679.5],
        [3150.75, 13830.25],
      ]);
    }
  });

  it("reads a typewriter report with dashes under the header", async () => {
    const lines = [
      "BANCO DE PRUEBA S.A.                         REPORTE DE MOVIMIENTOS",
      "",
      "FECHA       CONCEPTO                      IMPORTE        SALDO",
      "----------  ----------------------  ------------  -----------",
      "02/01/2026  SALDO INICIAL                    0.00    10,000.00",
      "05/01/2026  PAGO PROVEEDOR NORTE        -1,250.00     8,750.00",
      "10/01/2026  DEPOSITO EFECTIVO            3,500.50    12,250.50",
      "31/01/2026  INTERESES                        4.75    12,230.25",
      "",
      "TOTAL MOVIMIENTOS: 4",
    ];
    const found = await tablesOf(
      await build((paint) => lines.forEach((line, index) => line && paint.text(line, 40, 80 + index * 11, { mono: true, size: 8.5 }))),
    );
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.header).toEqual(["FECHA", "CONCEPTO", "IMPORTE", "SALDO"]);
    expect(table.rows).toEqual([
      [day(2026, 1, 2), "SALDO INICIAL", 0, 10000],
      [day(2026, 1, 5), "PAGO PROVEEDOR NORTE", -1250, 8750],
      [day(2026, 1, 10), "DEPOSITO EFECTIVO", 3500.5, 12250.5],
      [day(2026, 1, 31), "INTERESES", 4.75, 12230.25],
    ]);
  });

  it("joins a table that continues over pages and drops repeated headers, running headers and page numbers", async () => {
    let counter = 0;
    const page = (number: number) => (paint: Painter) => {
      paint.text("Banco Ejemplo · Estado de cuenta · Enero 2026", 50, 30, { size: 8 });
      paint.text(`Página ${number} de 3`, 545, 815, { size: 8, right: true });
      const top = number === 1 ? 140 : 70;
      if (number === 1) paint.text("Movimientos de la cuenta", 50, 110, { bold: true, size: 13 });
      row(paint, top, [["Fecha", 50], ["Descripción", 120], ["Importe", 450, true], ["Saldo", 545, true]], true);
      for (let index = 0; index < 12; index += 1) {
        counter += 1;
        const date = `${String(counter).padStart(2, "0")}/01/2026`;
        row(paint, top + 18 + index * 15, [[counter <= 31 ? date : `01/02/2026`, 50], [`Operación ${counter}`, 120], [`${counter},${String(counter * 7).padStart(3, "0")}.50`, 450, true], [`${counter * 3}.25`, 545, true]]);
      }
    };
    const found = await tablesOf(await build(page(1), page(2), page(3)));
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.pages).toEqual([0, 1, 2]);
    expect(table.header).toEqual(["Fecha", "Descripción", "Importe", "Saldo"]);
    expect(table.rows).toHaveLength(36);
    expect(table.rows[0]).toEqual([day(2026, 1, 1), "Operación 1", 1007.5, 3.25]);
    expect(table.rows[35]).toEqual([day(2026, 2, 1), "Operación 36", 36252.5, 108.25]);
    expect(table.rows.flat().some((cell) => typeof cell === "string" && /Página|Banco|Fecha/.test(cell))).toBe(false);
  });

  it("keeps two tables on the same page apart", async () => {
    const bytes = await build((paint) => {
      row(paint, 100, [["Producto", 50], ["Cantidad", 300, true], ["Precio", 400, true], ["Total", 545, true]], true);
      row(paint, 116, [["Arroz extra 5 kg", 50], ["4", 300, true], ["21.50", 400, true], ["86.00", 545, true]]);
      row(paint, 130, [["Aceite vegetal 1 L", 50], ["6", 300, true], ["9.90", 400, true], ["59.40", 545, true]]);
      row(paint, 144, [["Azúcar rubia 1 kg", 50], ["10", 300, true], ["3.80", 400, true], ["38.00", 545, true]]);
      paint.text("Pagos recibidos", 50, 190, { bold: true, size: 12 });
      row(paint, 215, [["Fecha", 50], ["Medio de pago", 160], ["Referencia", 300], ["Monto", 545, true]], true);
      row(paint, 231, [["03/02/2026", 50], ["Transferencia", 160], ["OP-000981", 300], ["120.00", 545, true]]);
      row(paint, 245, [["10/02/2026", 50], ["Yape", 160], ["OP-001044", 300], ["63.40", 545, true]]);
    });
    const found = await tablesOf(bytes);
    expect(found.tables.map((table) => table.header)).toEqual([
      ["Producto", "Cantidad", "Precio", "Total"],
      ["Fecha", "Medio de pago", "Referencia", "Monto"],
    ]);
    expect(found.tables[0].rows).toEqual([
      ["Arroz extra 5 kg", 4, 21.5, 86],
      ["Aceite vegetal 1 L", 6, 9.9, 59.4],
      ["Azúcar rubia 1 kg", 10, 3.8, 38],
    ]);
    expect(found.tables[1].rows).toEqual([
      [day(2026, 2, 3), "Transferencia", "OP-000981", 120],
      [day(2026, 2, 10), "Yape", "OP-001044", 63.4],
    ]);
  });

  it("splits two tables with the same columns under their own titles", async () => {
    const section = (paint: Painter, title: string, top: number, month: string) => {
      paint.text(title, 50, top, { bold: true, size: 12 });
      row(paint, top + 22, [["Fecha", 50], ["Concepto", 140], ["Monto", 545, true]], true);
      row(paint, top + 38, [[`05/${month}/2026`, 50], ["Alquiler de local", 140], ["S/ 2,500.00", 545, true]]);
      row(paint, top + 52, [[`12/${month}/2026`, 50], ["Luz y agua", 140], ["S/ 318.40", 545, true]]);
    };
    const bytes = await build((paint) => {
      section(paint, "Enero", 80, "01");
      section(paint, "Febrero", 180, "02");
    });
    const found = await tablesOf(bytes);
    expect(found.tables).toHaveLength(2);
    expect(found.tables.map((table) => table.rows.length)).toEqual([2, 2]);
    expect(found.tables[1].rows[0]).toEqual([day(2026, 2, 5), "Alquiler de local", 2500]);
    expect(found.tables[0].kinds).toEqual(["date", "text", "money"]);
  });

  it("decides an ambiguous 3.745 with the rest of the document", async () => {
    const sheet = (rate: string[], amounts: string[]) =>
      build((paint) => {
        row(paint, 100, [["Fecha", 50], ["Moneda", 130], ["T.C.", 260, true], ["Importe", 400, true], ["Equivalente", 545, true]], true);
        row(paint, 116, [["05/03/2026", 50], ["USD", 130], [rate[0], 260, true], [amounts[0], 400, true], [amounts[1], 545, true]]);
        row(paint, 130, [["06/03/2026", 50], ["USD", 130], [rate[1], 260, true], [amounts[2], 400, true], [amounts[3], 545, true]]);
        row(paint, 144, [["07/03/2026", 50], ["EUR", 130], [rate[2], 260, true], [amounts[4], 400, true], [amounts[5], 545, true]]);
      });
    const dotted = await tablesOf(await sheet(["3.745", "3.752", "4.081"], ["1,200.00", "4,494.00", "850.50", "3,191.08", "300.00", "1,224.30"]));
    expect(dotted.tables[0].rows.map((cells) => cells.slice(2))).toEqual([
      [3.745, 1200, 4494],
      [3.752, 850.5, 3191.08],
      [4.081, 300, 1224.3],
    ]);
    const commas = await tablesOf(await sheet(["3,745", "3,752", "4,081"], ["1.200,00", "4.494,00", "850,50", "3.191,08", "300,00", "1.224,30"]));
    expect(commas.tables[0].rows.map((cells) => cells.slice(2))).toEqual([
      [3.745, 1200, 4494],
      [3.752, 850.5, 3191.08],
      [4.081, 300, 1224.3],
    ]);
    expect(dotted.tables[0].kinds).toEqual(["date", "text", "number", "money", "money"]);
  });

  it("reports pages without text and still reads the others", async () => {
    const found = await tablesOf(
      await build(
        (paint) => paint.picture(),
        (paint) => {
          row(paint, 100, [["Mes", 50], ["Ventas", 300, true], ["Gastos", 400, true]], true);
          row(paint, 116, [["Enero", 50], ["15,200.00", 300, true], ["9,870.40", 400, true]]);
          row(paint, 130, [["Febrero", 50], ["13,950.00", 300, true], ["10,120.10", 400, true]]);
        },
      ),
    );
    expect(found.textless).toEqual([0]);
    expect(found.tables).toHaveLength(1);
    expect(found.tables[0].pages).toEqual([1]);
    expect(found.tables[0].rows).toEqual([
      ["Enero", 15200, 9870.4],
      ["Febrero", 13950, 10120.1],
    ]);
  });

  it("finds nothing in a scanned PDF or in a letter", async () => {
    const scanned = await tablesOf(await build((paint) => paint.picture()));
    expect(scanned).toMatchObject({ tables: [], pages: 1, textless: [0] });
    const letter = await tablesOf(
      await build((paint) => {
        paint.text("Lima, 3 de marzo de 2026", 50, 80);
        paint.text("Estimada señora Quispe:", 50, 120);
        paint.text("Le escribimos para confirmar la reunión del próximo lunes en nuestra oficina principal.", 50, 140);
        paint.text("Le pedimos traer su documento de identidad y la carta de presentación firmada.", 50, 154);
        paint.text("Atentamente,", 50, 200);
        paint.text("Recibido por:", 350, 200);
        paint.text("Carlos Ríos", 50, 240);
        paint.text("Firma y fecha", 350, 240);
      }),
    );
    expect(letter.tables).toEqual([]);
  });
});

describe("writing the tables", () => {
  it("writes typed cells to Excel, one sheet per table or all in one", async () => {
    const found = await tablesOf(await statement());
    const [table] = found.tables;
    const bytes = workbook([{ table, number: 1 }], "sheets", names);
    const [sheet] = readXlsx(bytes);
    expect(sheet.name).toBe("Tabla 1");
    expect(sheet.rows[0]).toEqual(["Fecha", "Descripción", "Cargo", "Abono", "Saldo"]);
    expect(sheet.rows[2]).toEqual([String(day(2026, 1, 5)), "Pago a proveedor Distribuidora Norte S.A.C. factura F001-0099", "-1250", "", "8750"]);
    const xml = strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);
    expect(xml).toContain(`<c r="A2" s="3"><v>${day(2026, 1, 2)}</v></c>`);
    expect(xml).toContain('<c r="C3" s="2"><v>-1250</v></c>');

    const other = { ...table, header: null };
    const single = readXlsx(workbook([{ table, number: 1 }, { table: other, number: 2 }], "single", names));
    expect(single).toHaveLength(1);
    expect(single[0].name).toBe("Tablas");
    expect(single[0].rows).toHaveLength(1 + 5 + 1 + 5);
    expect(single[0].rows[6]).toEqual(["Columna 1", "Columna 2", "Columna 3", "Columna 4", "Columna 5"]);
    expect(readXlsx(workbook([{ table, number: 1 }, { table: other, number: 2 }], "sheets", names)).map((item) => item.name)).toEqual(["Tabla 1", "Tabla 2"]);
  });

  it("writes CSV with plain values and copies with the reader's decimal mark", async () => {
    const [table] = (await tablesOf(await statement())).tables;
    const csv = tableCsv(table, names);
    expect(csv.startsWith("﻿Fecha,Descripción,Cargo,Abono,Saldo\r\n2026-01-02,Saldo inicial,,,10000.00\r\n2026-01-05,")).toBe(true);
    expect(csv).toContain("2026-01-31,Intereses,,4.75,12230.25");
    const tsv = tableTsv(table, names, "es-ES").split("\n");
    expect(tsv[0]).toBe("Fecha\tDescripción\tCargo\tAbono\tSaldo");
    expect(tsv[2]).toBe("2026-01-05\tPago a proveedor Distribuidora Norte S.A.C. factura F001-0099\t-1250,00\t\t8750,00");
    expect(headersOf({ ...table, header: null }, names)).toEqual(["Columna 1", "Columna 2", "Columna 3", "Columna 4", "Columna 5"]);
    expect(previewRows(table, "es-ES")[1]).toEqual(["2026-01-05", "Pago a proveedor Distribuidora Norte S.A.C. factura F001-0099", "-1250,00", "", "8750,00"]);
  });
});
