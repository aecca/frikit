import { describe, expect, it } from "vitest";
import { parseRange, readStyledBook, splitReferences, tinted } from "./book";
import { cellXml, encodePng, packXlsx } from "./sample";

const styles =
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;S/ &quot;#,##0.00"/></numFmts>' +
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><i/><u val="double"/><strike/><sz val="14"/><color theme="4" tint="0.39997558519241921"/><name val="Cambria"/></font>' +
  '<font><b val="0"/><sz val="9"/><color indexed="10"/><name val="Consolas"/></font></fonts>' +
  '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFC8743A"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="mediumGray"><fgColor rgb="FF000000"/><bgColor rgb="FFFFFFFF"/></patternFill></fill>' +
  '<fill><patternFill><fgColor theme="0" tint="-0.249977111117893"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border diagonalUp="1"><left style="thin"><color rgb="FF112233"/></left><right style="medium"/><top style="dashed"><color auto="1"/></top><bottom style="double"><color theme="1"/></bottom><diagonal style="hair"/></border></borders>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
  '<xf numFmtId="164" fontId="1" fillId="2" borderId="1" applyAlignment="1"><alignment horizontal="centerContinuous" vertical="top" wrapText="1" indent="2" textRotation="45"/></xf>' +
  '<xf numFmtId="14" fontId="2" fillId="3" borderId="0"><alignment horizontal="sideways" shrinkToFit="1"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="4" borderId="0"/></cellXfs></styleSheet>';

const sheet =
  '<sheetFormatPr defaultRowHeight="14.4" defaultColWidth="10" baseColWidth="9"/>' +
  '<cols><col min="2" max="3" width="20" customWidth="1"/><col min="4" max="4" width="8" hidden="1" style="3"/></cols>' +
  "<sheetData>" +
  `<row r="1" ht="30" customHeight="1">${cellXml("A1", "Título", 1)}${cellXml("B1", 1234.5, 1)}</row>` +
  `<row r="2" hidden="1" s="3" customFormat="1">${cellXml("A2", true)}${cellXml("C2", 45000, 2)}</row>` +
  `<row r="4">${cellXml("A4", null, 0, "SUM(B1:B2)")}<c r="B4" t="e"><v>#DIV/0!</v></c></row>` +
  "</sheetData>" +
  '<mergeCells count="2"><mergeCell ref="A1:C1"/><mergeCell ref="E5:E5"/></mergeCells>' +
  '<conditionalFormatting sqref="A1"><cfRule type="cellIs" priority="1"/></conditionalFormatting>' +
  '<printOptions gridLines="1" headings="1" horizontalCentered="1"/>' +
  '<pageSetup paperSize="5" orientation="landscape" pageOrder="overThenDown"/>' +
  '<rowBreaks count="2" manualBreakCount="2"><brk id="20" max="16383" man="1"/><brk id="40" max="16383" man="1"/></rowBreaks>' +
  '<colBreaks count="1" manualBreakCount="1"><brk id="6" max="1048575" man="1"/></colBreaks>' +
  '<drawing r:id="rId1"/>';

const pixel = encodePng(1, 1, Uint8Array.of(200, 116, 58, 255));

const drawing =
  '<xdr:twoCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>12700</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>25400</xdr:rowOff></xdr:from>' +
  "<xdr:to><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>6</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>" +
  '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Foto"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/></xdr:blipFill><xdr:spPr/></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>' +
  '<xdr:absoluteAnchor><xdr:pos x="127000" y="254000"/><xdr:ext cx="635000" cy="381000"/>' +
  '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="3" name="Otra"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/></xdr:blipFill><xdr:spPr/></xdr:pic><xdr:clientData/></xdr:absoluteAnchor>' +
  '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>8</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="1270000" cy="635000"/>' +
  '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="4" name="Gráfico"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm/>' +
  '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId9"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>' +
  '<xdr:oneCellAnchor><xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>8</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="635000" cy="635000"/>' +
  '<xdr:sp><xdr:nvSpPr><xdr:cNvPr id="5" name="Flecha"/><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr/></xdr:sp><xdr:clientData/></xdr:oneCellAnchor>';

const names =
  '<definedName name="_xlnm.Print_Area" localSheetId="0">Datos!$A$1:$C$40,Datos!$E$1:$F$2</definedName>' +
  '<definedName name="_xlnm.Print_Titles" localSheetId="0">Datos!$A:$A,Datos!$1:$2</definedName>' +
  "<definedName name=\"_xlnm.Print_Area\">'Hoja de Ana'!$B$2:$D$9</definedName>";

function sampleBook() {
  return readStyledBook(
    packXlsx({
      styles,
      names,
      sheets: [
        { name: "Datos", body: sheet, drawing, media: [pixel] },
        { name: "Hoja de Ana", body: `<sheetData><row r="2">${cellXml("B2", "Hola")}</row></sheetData>`, hidden: true },
      ],
    }),
  );
}

describe("readStyledBook", () => {
  it("reads fonts, fills, borders and alignment from the styles", () => {
    const book = sampleBook();
    const [plain, title, date, gray] = book.styles;
    expect(plain.font).toMatchObject({ name: "Calibri", size: 11, bold: false, color: "#000000" });
    expect(title.format).toBe('"S/ "#,##0.00');
    expect(title.font).toMatchObject({ name: "Cambria", size: 14, bold: true, italic: true, underline: "double", strike: true });
    expect(title.font.color).toBe(tinted("4472C4", 0.39997558519241921));
    expect(title.fill).toBe("#c8743a");
    expect(title.left).toEqual({ style: "thin", color: "#112233" });
    expect(title.right).toEqual({ style: "medium", color: "#000000" });
    expect(title.top?.style).toBe("dashed");
    expect(title.bottom).toEqual({ style: "double", color: "#000000" });
    expect(title.up?.style).toBe("hair");
    expect(title.down).toBeNull();
    expect(title).toMatchObject({ horizontal: "centerContinuous", vertical: "top", wrap: true, indent: 2, rotation: 45 });
    expect(date.format).toBe("mm-dd-yy");
    expect(date.font).toMatchObject({ name: "Consolas", size: 9, bold: false, color: "#ff0000" });
    expect(date.fill).toBe("#808080");
    expect(date).toMatchObject({ horizontal: "general", shrink: true });
    expect(gray.fill).toBe(tinted("FFFFFF", -0.249977111117893));
  });

  it("reads cells, sizes, merges and hidden rows and columns", () => {
    const [data] = sampleBook().sheets;
    expect(data.cells.get(0)?.get(0)).toEqual({ value: { type: "text", value: "Título" }, style: 1 });
    expect(data.cells.get(0)?.get(1)?.value).toMatchObject({ type: "number", value: 1234.5 });
    expect(data.cells.get(1)?.get(0)?.value).toEqual({ type: "boolean", value: true });
    expect(data.cells.get(3)?.get(0)?.value).toEqual({ type: "formula", value: "=SUM(B1:B2)" });
    expect(data.cells.get(3)?.get(1)?.value).toEqual({ type: "error", value: "#DIV/0!" });
    expect(data.rows.get(0)).toEqual({ height: 30, hidden: false, style: null });
    expect(data.rows.get(1)).toEqual({ height: null, hidden: true, style: 3 });
    expect(data.columns).toEqual([
      { first: 1, last: 2, width: 20, hidden: false, style: null },
      { first: 3, last: 3, width: 8, hidden: true, style: 3 },
    ]);
    expect(data).toMatchObject({ defaultHeight: 14.4, defaultWidth: 10, baseWidth: 9, zeroHeight: false, conditional: true });
    expect(data.merges).toEqual([{ top: 0, left: 0, bottom: 0, right: 2 }]);
  });

  it("reads the print setup, areas, titles and breaks", () => {
    const [data, hidden] = sampleBook().sheets;
    expect(data.setup).toEqual({ paper: "legal", landscape: true, gridLines: true, headings: true, centerX: true, centerY: false, acrossFirst: true });
    expect(data.printArea).toEqual([
      { top: 0, left: 0, bottom: 39, right: 2 },
      { top: 0, left: 4, bottom: 1, right: 5 },
    ]);
    expect(data.titleRows).toEqual([0, 1]);
    expect(data.titleColumns).toEqual([0, 0]);
    expect(data.rowBreaks).toEqual([20, 40]);
    expect(data.columnBreaks).toEqual([6]);
    expect(hidden).toMatchObject({ name: "Hoja de Ana", hidden: true, printArea: [{ top: 1, left: 1, bottom: 8, right: 3 }] });
  });

  it("reads pictures once and counts charts and shapes", () => {
    const book = sampleBook();
    const [data] = book.sheets;
    expect(book.images).toHaveLength(1);
    expect(book.images[0].type).toBe("png");
    expect(data.pictures).toEqual([
      { image: 0, anchor: { kind: "cells", from: { column: 1, columnOffset: 1, row: 2, rowOffset: 2 }, to: { column: 3, columnOffset: 0, row: 6, rowOffset: 0 } } },
      { image: 0, anchor: { kind: "absolute", x: 10, y: 20, width: 50, height: 30 } },
    ]);
    expect(data).toMatchObject({ charts: 1, shapes: 1, skippedImages: 0 });
  });

  it("reads Letter when the page setup names no paper and nothing without a page setup", () => {
    const book = readStyledBook(
      packXlsx({
        sheets: [
          { name: "Carta", body: `<sheetData><row r="1">${cellXml("A1", 1)}</row></sheetData><pageSetup orientation="portrait"/>` },
          { name: "Libre", body: `<sheetData><row r="1">${cellXml("A1", 2)}</row></sheetData>` },
        ],
      }),
    );
    expect(book.sheets.map((item) => item.setup.paper)).toEqual(["letter", null]);
  });

  it("refuses files that are not workbooks", () => {
    expect(() => readStyledBook(new TextEncoder().encode("hola"))).toThrow();
  });
});

describe("references", () => {
  it("parses cells, ranges, whole rows and whole columns", () => {
    expect(parseRange("B3")).toEqual({ top: 2, left: 1, bottom: 2, right: 1 });
    expect(parseRange("$C$10:$A$2")).toEqual({ top: 1, left: 0, bottom: 9, right: 2 });
    expect(parseRange("$1:$3")).toEqual({ top: 0, left: 0, bottom: 2, right: 16_383 });
    expect(parseRange("B:D")).toEqual({ top: 0, left: 1, bottom: 1_048_575, right: 3 });
    expect(parseRange("hola")).toBeNull();
  });

  it("splits a list of references and keeps quoted sheet names", () => {
    expect(splitReferences("'Ventas, 2026'!$A$1:$B$2,'Ana''s'!$C:$C,Hoja1!#REF!")).toEqual([
      { sheet: "Ventas, 2026", reference: "$A$1:$B$2" },
      { sheet: "Ana's", reference: "$C:$C" },
    ]);
  });

  it("applies tints like Excel", () => {
    expect(tinted("4472C4", 0)).toBe("#4472c4");
    expect(tinted("FFFFFF", -0.5)).toBe("#808080");
    expect(tinted("000000", 0.5)).toBe("#808080");
  });
});
