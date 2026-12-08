import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { readLayout } from "~/lib/mupdf/layout";
import type { Found } from "~/lib/pdf-tables/find";
import { classifyRows, defaultRules } from "./logic";
import { readStatements, statementsOf } from "./statement";

type Painter = {
  text: (text: string, x: number, y: number, options?: { bold?: boolean; size?: number; right?: boolean }) => void;
  picture: () => void;
};

type Draw = (paint: Painter) => void;

type Cells = [string, number, boolean?][];

const height = 842;
const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const names = { column: (number: number) => `Columna ${number}` };
const columns: [string, number, boolean?][] = [
  ["Fecha", 50],
  ["Descripción", 120],
  ["Cargo", 400, true],
  ["Abono", 470, true],
  ["Saldo", 545, true],
];
const pages = [
  [
    ["03/01/2026", "Taxi al aeropuerto", "45.00", "", "4,955.00"],
    ["05/01/2026", "Supermercado compra semanal", "312.40", "", "4,642.60"],
    ["08/01/2026", "Pago de luz", "128.90", "", "4,513.70"],
    ["10/01/2026", "Transferencia recibida", "", "1,500.00", "6,013.70"],
    ["12/01/2026", "Restaurante almuerzo", "86.50", "", "5,927.20"],
    ["15/01/2026", "Peaje autopista", "7.50", "", "5,919.70"],
  ],
  [
    ["18/01/2026", "Farmacia", "54.30", "", "5,865.40"],
    ["20/01/2026", "Pago de internet", "99.00", "", "5,766.40"],
    ["24/01/2026", "Supermercado compra semanal", "276.15", "", "5,490.25"],
    ["28/01/2026", "Comisión de mantenimiento", "12.00", "", "5,478.25"],
    ["31/01/2026", "Intereses ganados", "", "3.10", "5,481.35"],
  ],
];

async function build(...draws: Draw[]) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const image = await document.embedPng(pixel);
  for (const draw of draws) {
    const page = document.addPage([595, height]);
    draw({
      text(text, x, y, options = {}) {
        const font = options.bold ? bold : regular;
        const size = options.size ?? 9;
        page.drawText(text, { x: options.right ? x - font.widthOfTextAtSize(text, size) : x, y: height - y, size, font });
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

function movement(paint: Painter, y: number, texts: string[], bold = false) {
  row(
    paint,
    y,
    texts.map((text, index): [string, number, boolean?] => [text, columns[index][1], columns[index][2]]),
    bold,
  );
}

function statement(...before: Draw[]) {
  const sheets = pages.map(
    (movements, index): Draw =>
      (paint) => {
        paint.text("Banco Ejemplo · Estado de cuenta · Enero de 2026", 50, 30, { size: 8 });
        const top = index === 0 ? 150 : 70;
        if (index === 0) {
          paint.text("Banco Ejemplo", 50, 62, { bold: true, size: 16 });
          paint.text("Titular: Persona de Prueba", 50, 84);
          paint.text("Cuenta de ahorros 000-0000000", 300, 84);
          paint.text("Movimientos", 50, 124, { bold: true, size: 12 });
        }
        movement(
          paint,
          top,
          columns.map(([name]) => name),
          true,
        );
        movements.forEach((texts, line) => movement(paint, top + 18 + line * 14, texts));
        if (index === pages.length - 1) paint.text("Este estado de cuenta se considera conforme si no se observa en 30 días.", 50, top + 18 + movements.length * 14 + 30);
        paint.text("Banco Ejemplo · Consultas en cualquier agencia", 50, 805, { size: 8 });
        paint.text(`Página ${index + 1} de ${pages.length}`, 545, 820, { size: 8, right: true });
      },
  );
  return build(...before, ...sheets);
}

async function read(bytes: Uint8Array) {
  return readStatements(await readLayout(bytes), "es-PE", names, undefined, async () => {});
}

describe("reading a statement PDF", () => {
  it("gives the classifier the movements of both pages, without repeated headers or footers", async () => {
    const found = await read(await statement());
    expect(found).toMatchObject({ main: 0, textless: [], scanned: false });
    expect(found.tables).toHaveLength(1);
    const [table] = found.tables;
    expect(table.headers).toEqual(["Fecha", "Descripción", "Cargo", "Abono", "Saldo"]);
    expect(table.rows).toEqual([
      ["2026-01-03", "Taxi al aeropuerto", "45.00", "", "4955.00"],
      ["2026-01-05", "Supermercado compra semanal", "312.40", "", "4642.60"],
      ["2026-01-08", "Pago de luz", "128.90", "", "4513.70"],
      ["2026-01-10", "Transferencia recibida", "", "1500.00", "6013.70"],
      ["2026-01-12", "Restaurante almuerzo", "86.50", "", "5927.20"],
      ["2026-01-15", "Peaje autopista", "7.50", "", "5919.70"],
      ["2026-01-18", "Farmacia", "54.30", "", "5865.40"],
      ["2026-01-20", "Pago de internet", "99.00", "", "5766.40"],
      ["2026-01-24", "Supermercado compra semanal", "276.15", "", "5490.25"],
      ["2026-01-28", "Comisión de mantenimiento", "12.00", "", "5478.25"],
      ["2026-01-31", "Intereses ganados", "", "3.10", "5481.35"],
    ]);
    expect(table).toMatchObject({ textCol: 1, amountCol: 2 });

    const result = classifyRows({ rows: table.rows, textCol: table.textCol, amountCol: table.amountCol, rules: defaultRules, overrides: {}, uncategorized: "Sin categoría" });
    expect(result.categories).toEqual([
      "Transporte",
      "Alimentación",
      "Servicios e impuestos",
      "Sin categoría",
      "Alimentación",
      "Transporte",
      "Sin categoría",
      "Servicios e impuestos",
      "Alimentación",
      "Sin categoría",
      "Sin categoría",
    ]);
    expect(result.summary.map((item) => [item.category, item.sum])).toEqual([
      ["Alimentación", 675.05],
      ["Servicios e impuestos", 227.9],
      ["Sin categoría", 66.3],
      ["Transporte", 52.5],
    ]);
    expect(result.totalSum).toBe(1021.75);
  });

  it("offers every table with text and amounts, starting with the largest", async () => {
    const found = await read(
      await build((paint) => {
        paint.text("Banco Ejemplo", 50, 50, { bold: true, size: 16 });
        paint.text("Resumen del periodo", 50, 90, { bold: true, size: 12 });
        row(paint, 112, [["Saldo anterior", 200, true], ["Consumos", 300, true], ["Pagos", 400, true], ["Saldo actual", 500, true]], true);
        row(paint, 128, [["1,200.00", 200, true], ["845.30", 300, true], ["1,000.00", 400, true], ["1,045.30", 500, true]]);
        paint.text("Compras en cuotas", 50, 170, { bold: true, size: 12 });
        row(paint, 192, [["Fecha", 50], ["Descripción", 120], ["Cuota", 400, true], ["Importe", 545, true]], true);
        row(paint, 208, [["05/01/2026", 50], ["Televisor", 120], ["3/12", 400, true], ["150.00", 545, true]]);
        row(paint, 222, [["12/01/2026", 50], ["Refrigeradora", 120], ["1/6", 400, true], ["210.00", 545, true]]);
        paint.text("Consumos del periodo", 50, 262, { bold: true, size: 12 });
        row(paint, 284, [["Fecha", 50], ["Descripción", 120], ["Importe", 545, true]], true);
        row(paint, 300, [["02/01/2026", 50], ["Restaurante cena", 120], ["120.00", 545, true]]);
        row(paint, 314, [["06/01/2026", 50], ["Taxi", 120], ["35.50", 545, true]]);
        row(paint, 328, [["09/01/2026", 50], ["Supermercado", 120], ["410.80", 545, true]]);
        row(paint, 342, [["15/01/2026", 50], ["Cine", 120], ["279.00", 545, true]]);
      }),
    );
    expect(found.tables.map((table) => table.headers)).toEqual([
      ["Fecha", "Descripción", "Cuota", "Importe"],
      ["Fecha", "Descripción", "Importe"],
    ]);
    expect(found.tables.map((table) => [table.textCol, table.amountCol])).toEqual([
      [1, 3],
      [1, 2],
    ]);
    expect(found.main).toBe(1);
    expect(found.tables[1].rows[1]).toEqual(["2026-01-06", "Taxi", "35.50"]);
  });

  it("reads the pages with text and says which ones have none", async () => {
    const found = await read(await statement((paint) => paint.picture()));
    expect(found).toMatchObject({ textless: [0], scanned: false });
    expect(found.tables).toHaveLength(1);
    expect(found.tables[0].rows).toHaveLength(11);
  });

  it("tells a scanned PDF apart", async () => {
    expect(await read(await build((paint) => paint.picture()))).toEqual({ tables: [], main: 0, textless: [0], scanned: true });
  });
});

describe("choosing the columns", () => {
  const table = (header: string[] | null, kinds: Found["tables"][number]["kinds"], rows: Found["tables"][number]["rows"]) => ({ pages: [0], header, kinds, rows });

  it("sums the amount, not the balance", () => {
    const found: Found = {
      pages: 1,
      textless: [],
      tables: [
        table(
          ["Fecha", "Detalle", "Saldo", "Valor"],
          ["date", "text", "money", "number"],
          [
            [46023, "Compra en tienda", 1250000, -45000],
            [46024, "Pago de nómina", 3250000, 2000000],
          ],
        ),
      ],
    };
    expect(statementsOf(found, names).tables[0]).toEqual({
      headers: ["Fecha", "Detalle", "Saldo", "Valor"],
      rows: [
        ["2026-01-01", "Compra en tienda", "1250000.00", "-45000"],
        ["2026-01-02", "Pago de nómina", "3250000.00", "2000000"],
      ],
      textCol: 1,
      amountCol: 3,
    });
  });

  it("keeps a table with text but no amounts only when nothing better is there", () => {
    const words = table(null, ["text", "text"], [
      ["Muy conforme", "A"],
      ["Poco conforme", "B"],
    ]);
    const priced = table(["Concepto", "Monto"], ["text", "money"], [
      ["Alquiler", 1500],
      ["Luz", 120.5],
    ]);
    expect(statementsOf({ pages: 1, textless: [], tables: [words] }, names).tables).toEqual([
      { headers: ["Columna 1", "Columna 2"], rows: [["Muy conforme", "A"], ["Poco conforme", "B"]], textCol: 0, amountCol: null },
    ]);
    expect(statementsOf({ pages: 1, textless: [], tables: [words, priced] }, names).tables.map((item) => item.headers)).toEqual([["Concepto", "Monto"]]);
    expect(statementsOf({ pages: 1, textless: [], tables: [table(["Monto"], ["money"], [[10], [20]])] }, names)).toEqual({ tables: [], main: 0, textless: [], scanned: false });
  });
});
