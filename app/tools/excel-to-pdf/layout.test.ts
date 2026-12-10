import { describe, expect, it } from "vitest";
import { columnName, formatBookNumber } from "~/lib/xlsx";
import { readStyledBook } from "./book";
import { layoutBook, type Options, type Page, papers, type Texts, wrapLines } from "./layout";
import { budgetXlsx, cellXml, packXlsx } from "./sample";

const texts: Texts = { locale: "es-PE", booleans: { true: "VERDADERO", false: "FALSO" }, page: (number, total) => `Página ${number} de ${total}` };

const options: Options = {
  sheets: [0],
  paper: "a4",
  orientation: "auto",
  fit: "width",
  margins: "normal",
  gridlines: "file",
  titles: true,
  headings: false,
  area: true,
  hidden: false,
  numbers: false,
};

const styles =
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF6E7D4"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left/><right/><top/><bottom style="double"><color rgb="FF3B2418"/></bottom><diagonal/></border></borders>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"><alignment wrapText="1"/></xf></cellXfs></styleSheet>';

type Value = string | number | boolean | null;

function sheetData(rows: readonly (readonly Value[])[], style = (_row: number, _column: number) => 0) {
  return `<sheetData>${rows
    .map(
      (row, index) =>
        `<row r="${index + 1}">${row
          .map((value, column) => (value === null ? "" : cellXml(`${columnName(column)}${index + 1}`, value, style(index, column))))
          .join("")}</row>`,
    )
    .join("")}</sheetData>`;
}

function bookOf(body: string, names = "") {
  return readStyledBook(packXlsx({ styles, names, sheets: [{ name: "Hoja1", body }] }));
}

function words(page: Page) {
  return page.marks.flatMap((mark) => (mark.kind === "text" ? [mark.text] : []));
}

function pages(layout: ReturnType<typeof layoutBook>) {
  return Array.from({ length: layout.count }, (_, index) => layout.page(index));
}

function table(rows: number, columns: number) {
  return Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => (row === 0 ? `Col ${column + 1}` : row * 100 + column)));
}

describe("layoutBook", () => {
  it("puts a small table on one portrait page with its formats", () => {
    const book = bookOf(sheetData([["Producto", "Precio"], ["Café", 1234.5], ["Té", -8]], (row, column) => (row > 0 && column === 1 ? 1 : 0)));
    const layout = layoutBook(book, options, texts);
    expect(layout.count).toBe(1);
    expect(layout.cells).toBe(6);
    const page = layout.page(0);
    expect([page.width, page.height]).toEqual([...papers.a4]);
    expect(words(page)).toEqual(expect.arrayContaining(["Producto", "Café", formatBookNumber(1234.5, "#,##0.00", "es-PE"), formatBookNumber(-8, "#,##0.00;[Red]-#,##0.00", "es-PE")]));
    const negative = page.marks.find((mark) => mark.kind === "text" && mark.text.includes("8"));
    expect(negative).toMatchObject({ color: "#ff0000" });
  });

  it("fits wide sheets to the width and turns them when the orientation is automatic", () => {
    const book = bookOf(sheetData(table(10, 24)));
    const fitted = layoutBook(book, options, texts);
    expect(fitted.count).toBe(1);
    const page = fitted.page(0);
    expect(page.width).toBeGreaterThan(page.height);
    const sizes = page.marks.flatMap((mark) => (mark.kind === "text" ? [mark.size] : []));
    expect(Math.max(...sizes)).toBeLessThan(11);
    const actual = layoutBook(book, { ...options, fit: "actual", orientation: "portrait" }, texts);
    expect(actual.count).toBeGreaterThan(1);
    expect(actual.page(0).width).toBeLessThan(actual.page(0).height);
  });

  it("fits a long sheet on one page only when asked", () => {
    const book = bookOf(sheetData(table(200, 3)));
    expect(layoutBook(book, options, texts).count).toBeGreaterThan(1);
    expect(layoutBook(book, { ...options, fit: "page" }, texts).count).toBe(1);
  });

  it("repeats the print titles on every page", () => {
    const rows = [["Encabezado", "Monto"], ...Array.from({ length: 150 }, (_, index) => [`Fila ${index + 1}`, index])];
    const book = bookOf(sheetData(rows), '<definedName name="_xlnm.Print_Titles" localSheetId="0">Hoja1!$1:$1</definedName>');
    const repeated = pages(layoutBook(book, options, texts));
    expect(repeated.length).toBeGreaterThan(1);
    for (const page of repeated) expect(words(page)).toContain("Encabezado");
    const plain = pages(layoutBook(book, { ...options, titles: false }, texts));
    expect(words(plain[1])).not.toContain("Encabezado");
  });

  it("prints only the print area unless told otherwise", () => {
    const book = bookOf(sheetData(table(10, 3)), '<definedName name="_xlnm.Print_Area" localSheetId="0">Hoja1!$A$1:$B$5</definedName>');
    const inside = words(layoutBook(book, options, texts).page(0));
    expect(inside).toContain("Col 2");
    expect(inside).not.toContain("Col 3");
    expect(inside).not.toContain("600");
    const everything = words(layoutBook(book, { ...options, area: false }, texts).page(0));
    expect(everything).toEqual(expect.arrayContaining(["Col 3", "600"]));
  });

  it("leaves hidden rows and columns out unless asked", () => {
    const body =
      '<cols><col min="2" max="2" width="12" hidden="1" customWidth="1"/></cols>' +
      sheetData([["Visible", "Oculta", "Otra"], ["Fila oculta"], ["Final"]]).replace('<row r="2">', '<row r="2" hidden="1">');
    const book = bookOf(body);
    const shown = layoutBook(book, options, texts);
    expect(words(shown.page(0))).toEqual(["Visible", "Otra", "Final"]);
    expect(shown.cells).toBe(3);
    expect(words(layoutBook(book, { ...options, hidden: true }, texts).page(0))).toEqual(["Visible", "Oculta", "Otra", "Fila oculta", "Final"]);
  });

  it("adds row and column headings and page numbers", () => {
    const book = bookOf(sheetData([["Uno", "Dos"], ["Tres", "Cuatro"]]));
    const page = layoutBook(book, { ...options, headings: true, numbers: true }, texts).page(0);
    expect(words(page)).toEqual(expect.arrayContaining(["A", "B", "1", "2", "Página 1 de 1"]));
  });

  it("draws gridlines as the file says unless they are forced", () => {
    const gridColor = (page: Page) => page.marks.filter((mark) => mark.kind === "line" && mark.color === "#c8c8c8").length;
    const data = sheetData([["Uno", "Dos"], ["Tres", "Cuatro"]]);
    const withGrid = bookOf(`${data}<printOptions gridLines="1"/>`);
    const withoutGrid = bookOf(data);
    expect(gridColor(layoutBook(withGrid, options, texts).page(0))).toBeGreaterThan(0);
    expect(gridColor(layoutBook(withGrid, { ...options, gridlines: "off" }, texts).page(0))).toBe(0);
    expect(gridColor(layoutBook(withoutGrid, options, texts).page(0))).toBe(0);
    expect(gridColor(layoutBook(withoutGrid, { ...options, gridlines: "on" }, texts).page(0))).toBeGreaterThan(0);
  });

  it("centers a merged title over its cells and keeps its fill and border", () => {
    const body = `${sheetData([["Resumen", null, null, null], [1, 2, 3, 4]], (row) => (row === 0 ? 2 : 0))}<mergeCells count="1"><mergeCell ref="A1:D1"/></mergeCells>`;
    const page = layoutBook(bookOf(body), options, texts).page(0);
    const fills = page.marks.filter((mark) => mark.kind === "fill");
    expect(fills).toHaveLength(1);
    const [fill] = fills;
    if (fill.kind !== "fill") throw new Error("fill");
    expect(fill.color).toBe("#f6e7d4");
    const title = page.marks.find((mark) => mark.kind === "text" && mark.text === "Resumen");
    if (title?.kind !== "text") throw new Error("title");
    expect(title.face.bold).toBe(true);
    expect(title.x + title.width / 2).toBeCloseTo(fill.box.x + fill.box.width / 2, 0);
    const doubles = page.marks.filter((mark) => mark.kind === "line" && mark.color === "#3b2418");
    expect(doubles).toHaveLength(2);
  });

  it("wraps long text and makes the row taller", () => {
    const long = "Una descripción bastante larga que no entra en una sola línea de esta columna";
    const body = `<cols><col min="1" max="1" width="14" customWidth="1"/></cols>${sheetData([[long], ["Debajo"]], (row) => (row === 0 ? 3 : 0))}`;
    const page = layoutBook(bookOf(body), options, texts).page(0);
    const lines = page.marks.filter((mark) => mark.kind === "text" && mark.text !== "Debajo");
    expect(lines.length).toBeGreaterThan(2);
    const below = page.marks.find((mark) => mark.kind === "text" && mark.text === "Debajo");
    const lowest = Math.max(...lines.map((mark) => (mark.kind === "text" ? mark.y : 0)));
    expect(below?.kind === "text" && below.y).toBeGreaterThan(lowest);
  });

  it("lets plain text spill into empty cells to its right", () => {
    const body = `<cols><col min="1" max="2" width="6" customWidth="1"/></cols>${sheetData([["Texto que sigue de largo", null], ["Uno", "Dos"]])}`;
    const page = layoutBook(bookOf(body), options, texts).page(0);
    const spill = page.marks.find((mark) => mark.kind === "text" && mark.text.startsWith("Texto"));
    expect(spill?.kind === "text" && spill.text).toBe("Texto que sigue de largo");
  });

  it("fills a number that does not fit with #", () => {
    const body = `<cols><col min="1" max="1" width="3" customWidth="1"/></cols>${sheetData([[123456789.12]], () => 1)}`;
    const shown = words(layoutBook(bookOf(body), options, texts).page(0));
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatch(/^#+$/);
  });

  it("counts formulas without a saved result and characters the PDF cannot show", () => {
    const body = `<sheetData><row r="1">${cellXml("A1", null, 0, "SUM(B1:B2)")}${cellXml("B1", "漢字 y ñandú")}</row></sheetData>`;
    const layout = layoutBook(bookOf(body), options, texts);
    expect(layout.formulas).toBe(1);
    expect(layout.cells).toBe(1);
    expect(layout.lost).toEqual(["漢", "字"]);
    expect(words(layout.page(0))).toEqual(["?? y ñandú"]);
  });

  it("starts a new page at manual row breaks", () => {
    const body = `${sheetData(table(12, 2))}<rowBreaks count="1" manualBreakCount="1"><brk id="6" max="16383" man="1"/></rowBreaks>`;
    const book = bookOf(body);
    const split = pages(layoutBook(book, options, texts));
    expect(split).toHaveLength(2);
    expect(words(split[1])[0]).toBe("600");
    expect(layoutBook(book, { ...options, fit: "page" }, texts).count).toBe(1);
  });

  it("skips sheets that are empty or not selected", () => {
    const book = readStyledBook(
      packXlsx({
        sheets: [
          { name: "Vacía", body: "<sheetData/>" },
          { name: "Datos", body: sheetData([["Hola"]]) },
        ],
      }),
    );
    expect(layoutBook(book, { ...options, sheets: [0] }, texts).count).toBe(0);
    expect(layoutBook(book, { ...options, sheets: [] }, texts).count).toBe(0);
    const layout = layoutBook(book, { ...options, sheets: [0, 1] }, texts);
    expect(layout.count).toBe(1);
    expect(layout.page(0).sheet).toBe(1);
  });

  it("lays out the sample budget with its logo, landscape schedule and totals", () => {
    const book = readStyledBook(budgetXlsx());
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(["Presupuesto", "Cronograma"]);
    const layout = layoutBook(book, { ...options, sheets: [0, 1] }, texts);
    expect(layout.count).toBe(2);
    expect(layout.lost).toEqual([]);
    expect(layout.formulas).toBe(0);
    const [budget, schedule] = pages(layout);
    expect(budget.width).toBeLessThan(budget.height);
    expect(schedule.width).toBeGreaterThan(schedule.height);
    expect(words(budget)).toEqual(expect.arrayContaining(["Total", formatBookNumber(54256.4, '"S/ "#,##0.00', "es-PE"), "m²"]));
    expect(words(budget)).not.toContain("A cargo de");
    expect(budget.marks.filter((mark) => mark.kind === "image")).toHaveLength(1);
    expect(schedule.marks.some((mark) => mark.kind === "line" && mark.color === "#c8c8c8")).toBe(true);
  });
});

describe("wrapLines", () => {
  const measure = (text: string) => text.length;

  it("breaks between words and inside words that are too long", () => {
    expect(wrapLines("uno dos tres", 7, measure)).toEqual(["uno dos", "tres"]);
    expect(wrapLines("abcdefghij", 4, measure)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapLines("uno\n\ndos", 10, measure)).toEqual(["uno", "", "dos"]);
  });
});
