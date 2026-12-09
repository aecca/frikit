import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { formatBookNumber, formatKind, momentOf, readWorkbook, readXlsx, serialOf, writeXlsx } from "./xlsx";

const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

function workbook(sheetXml: string, { date1904 = false } = {}) {
  return zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="${spreadsheet}" xmlns:r="r">${date1904 ? '<workbookPr date1904="1"/>' : ""}<sheets><sheet name="Ventas &amp; más" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/sharedStrings.xml": strToU8(
      `<sst xmlns="${spreadsheet}"><si><t>Fecha</t></si><si/><si><r><t>Ñandú</t></r><r><t xml:space="preserve"> SAC</t></r></si><si><t>Línea_x000D_</t></si></sst>`,
    ),
    "xl/styles.xml": strToU8(
      `<styleSheet xmlns="${spreadsheet}"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;S/&quot; #,##0.00"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>` +
        '<cellXfs count="6"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"><alignment/></xf><xf numFmtId="14"/><xf numFmtId="49"/></cellXfs></styleSheet>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${spreadsheet}"><sheetData>${sheetXml}</sheetData></worksheet>`),
  });
}

describe("readWorkbook", () => {
  const bytes = workbook(
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Monto</t></is></c></row>' +
      '<row r="2" spans="1:3" customHeight="1"/>' +
      '<row r="3"><c r="A3" s="1"><v>46096</v></c><c r="B3" t="s"><v>2</v></c><c r="C3" s="2"><v>1234.56</v></c><c r="D3" s="3"><v>0.153</v></c><c r="E3" t="b"><v>1</v></c></row>' +
      '<row r="4"><c r="A4" s="4"><v>46024</v></c><c r="C4" s="2"><v>-12.5</v></c><c r="D4"><f>C4*2</f></c><c r="E4" t="e"><v>#DIV/0!</v></c><c r="F4" t="str"><v>hola</v></c></row>' +
      '<row r="5"><c r="A5" t="d"><v>2026-03-15T14:30:00</v></c><c r="B5" t="s"><v>3</v></c><c r="C5"><v>0.30000000000000004</v></c><c r="D5" s="5"><v>123</v></c></row>',
  );

  it("keeps each cell's type and number format", () => {
    const book = readWorkbook(bytes);
    expect(book.date1904).toBe(false);
    expect(book.sheets).toHaveLength(1);
    const [sheet] = book.sheets;
    expect(sheet.name).toBe("Ventas & más");
    expect(sheet.rows).toHaveLength(4);
    expect(sheet.rows[0]).toEqual([{ type: "text", value: "Fecha" }, null, { type: "text", value: "Monto" }, null, null, null]);
    expect(sheet.rows[1].slice(0, 5)).toEqual([
      { type: "number", value: 46096, format: "dd/mm/yyyy", raw: "46096" },
      { type: "text", value: "Ñandú SAC" },
      { type: "number", value: 1234.56, format: '"S/" #,##0.00', raw: "1234.56" },
      { type: "number", value: 0.153, format: "0.0%", raw: "0.153" },
      { type: "boolean", value: true },
    ]);
    expect(sheet.rows[2]).toEqual([
      { type: "number", value: 46024, format: "mm-dd-yy", raw: "46024" },
      null,
      { type: "number", value: -12.5, format: '"S/" #,##0.00', raw: "-12.5" },
      { type: "formula", value: "=C4*2" },
      { type: "error", value: "#DIV/0!" },
      { type: "text", value: "hola" },
    ]);
    expect(sheet.rows[3][0]).toMatchObject({ type: "number", value: serialOf({ year: 2026, month: 3, day: 15, hour: 14, minute: 30, second: 0 }) });
    expect(sheet.rows[3][1]).toEqual({ type: "text", value: "Línea\r" });
    expect(sheet.rows[3][3]).toEqual({ type: "number", value: 123, format: "@", raw: "123" });
  });

  it("still gives the raw text through readXlsx", () => {
    expect(readXlsx(bytes)[0].rows).toEqual([
      ["Fecha", "", "Monto", "", "", ""],
      ["46096", "Ñandú SAC", "1234.56", "0.153", "TRUE", ""],
      ["46024", "", "-12.5", "", "#DIV/0!", "hola"],
      ["2026-03-15T14:30:00", "Línea\r", "0.30000000000000004", "123", "", ""],
    ]);
  });

  it("reads workbooks that count days from 1904", () => {
    const book = readWorkbook(workbook('<row r="1"><c r="A1" s="1"><v>44634</v></c></row>', { date1904: true }));
    expect(book.date1904).toBe(true);
    expect(momentOf(44634, true)).toMatchObject({ year: 2026, month: 3, day: 15 });
    expect(formatBookNumber(44634, "dd/mm/yyyy", "es-PE", true)).toBe("15/03/2026");
  });

  it("reads workbooks whose tags carry a namespace prefix", () => {
    const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const head = '﻿<?xml version="1.0" encoding="utf-8"?>';
    const text = (value: string) => `<x:c t="inlineStr"><x:is><x:t>${value}</x:t></x:is></x:c>`;
    const book = readWorkbook(
      zipSync({
        "_rels/.rels": strToU8(`${head}<Relationships><Relationship Target="/xl/workbook.xml" Id="R1"/></Relationships>`),
        "xl/workbook.xml": strToU8(
          `${head}<x:workbook xmlns:x="${spreadsheet}"><x:workbookPr date1904="1"/><x:sheets>` +
            `<x:sheet name="Categorías" sheetId="1" r:id="Ra1" xmlns:r="${relationships}"/>` +
            `<x:sheet name="Listas" sheetId="2" r:id="Rb2" xmlns:r="${relationships}"/></x:sheets></x:workbook>`,
        ),
        "xl/_rels/workbook.xml.rels": strToU8(
          `${head}<Relationships><Relationship Target="/xl/worksheets/categorias.xml" Id="Ra1"/><Relationship Target="/xl/worksheets/listas.xml" Id="Rb2"/></Relationships>`,
        ),
        "xl/styles.xml": strToU8(
          `${head}<x:styleSheet xmlns:x="${spreadsheet}"><x:numFmts count="1"><x:numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/></x:numFmts>` +
            '<x:cellXfs count="2"><x:xf numFmtId="0"/><x:xf numFmtId="165"/></x:cellXfs></x:styleSheet>',
        ),
        "xl/sharedStrings.xml": strToU8(
          `${head}<x:sst xmlns:x="${spreadsheet}"><x:si><x:r><x:t>Acti</x:t></x:r><x:r><x:t>va</x:t></x:r><x:rPh sb="0" eb="1"><x:t>ア</x:t></x:rPh></x:si></x:sst>`,
        ),
        "xl/worksheets/categorias.xml": strToU8(
          `${head}<x:worksheet xmlns:x="${spreadsheet}"><x:sheetData>` +
            `<x:row r="1">${text("Nombre")}${text("Creada")}${text("Estado")}</x:row>` +
            `<x:row r="2">${text("Bebidas &amp; jugos")}<x:c s="1"><x:v>44634.5</x:v></x:c><x:c t="s"><x:v>0</x:v></x:c></x:row>` +
            '</x:sheetData></x:worksheet>',
        ),
        "xl/worksheets/listas.xml": strToU8(
          `<hoja:worksheet xmlns:hoja="${spreadsheet}"><hoja:sheetData><hoja:row><hoja:c t="inlineStr"><hoja:is><hoja:t>Activa</hoja:t></hoja:is></hoja:c></hoja:row></hoja:sheetData></hoja:worksheet>`,
        ),
      }),
    );
    expect(book.date1904).toBe(true);
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(["Categorías", "Listas"]);
    expect(book.sheets[0].rows).toEqual([
      [
        { type: "text", value: "Nombre" },
        { type: "text", value: "Creada" },
        { type: "text", value: "Estado" },
      ],
      [
        { type: "text", value: "Bebidas & jugos" },
        { type: "number", value: 44634.5, format: "yyyy-mm-dd hh:mm", raw: "44634.5" },
        { type: "text", value: "Activa" },
      ],
    ]);
    expect(book.sheets[1].rows).toEqual([[{ type: "text", value: "Activa" }]]);
  });
});

describe("Excel serial dates", () => {
  it("converts both ways, including the 1900 leap-year quirk", () => {
    expect(serialOf({ year: 2026, month: 3, day: 15, hour: 0, minute: 0, second: 0 })).toBe(46096);
    expect(serialOf({ year: 1900, month: 3, day: 1, hour: 0, minute: 0, second: 0 })).toBe(61);
    expect(serialOf({ year: 1900, month: 2, day: 28, hour: 0, minute: 0, second: 0 })).toBe(59);
    expect(serialOf({ year: 1900, month: 1, day: 1, hour: 12, minute: 0, second: 0 })).toBe(1.5);
    expect(momentOf(46096.6041666667)).toEqual({ year: 2026, month: 3, day: 15, hour: 14, minute: 30, second: 0 });
    expect(momentOf(1)).toMatchObject({ year: 1900, month: 1, day: 1 });
    expect(momentOf(61)).toMatchObject({ year: 1900, month: 3, day: 1 });
  });
});

describe("formatBookNumber", () => {
  it("shows dates and times the way the cell asks", () => {
    expect(formatBookNumber(46096, "dd/mm/yyyy", "es-PE")).toBe("15/03/2026");
    expect(formatBookNumber(46096, "mm-dd-yy", "es-PE")).toBe("15/03/2026");
    expect(formatBookNumber(46096, "mm-dd-yy", "en-US")).toBe("03/15/2026");
    expect(formatBookNumber(46096.6041666667, "m/d/yy h:mm", "es-AR")).toBe("15/03/2026 14:30");
    expect(formatBookNumber(46096.6041666667, "dd/mm/yyyy hh:mm", "es-PE")).toBe("15/03/2026 14:30");
    expect(formatBookNumber(46096, 'd "de" mmmm "de" yyyy', "es-PE")).toBe("15 de marzo de 2026");
    expect(formatBookNumber(46096, "dddd d-mmm-yy", "en-US")).toBe("Sunday 15-Mar-26");
    expect(formatBookNumber(0.5, "h:mm AM/PM", "en-US")).toBe("12:00 PM");
    expect(formatBookNumber(0.25, "hh:mm:ss", "es-PE")).toBe("06:00:00");
    expect(formatBookNumber(1.5, "[h]:mm:ss", "es-PE")).toBe("36:00:00");
    expect(formatBookNumber(0.000011574, "mm:ss.0", "es-AR")).toBe("00:01,0");
  });

  it("shows percents, currency and grouping with the reader's separators", () => {
    expect(formatBookNumber(0.153, "0.0%", "es-AR")).toBe("15,3%");
    expect(formatBookNumber(0.153, "0.0%", "es-PE")).toBe("15.3%");
    expect(formatBookNumber(1234.56, '"S/" #,##0.00', "es-PE")).toBe("S/ 1,234.56");
    expect(formatBookNumber(1234.56, '"S/" #,##0.00', "es-AR")).toBe("S/ 1.234,56");
    expect(formatBookNumber(1234.56, '"S/" #,##0.00', "es-ES")).toBe("S/ 1.234,56");
    expect(formatBookNumber(-12.5, '"S/" #,##0.00', "es-AR")).toBe("-S/ 12,50");
    expect(formatBookNumber(-1234.5, "#,##0.00;(#,##0.00)", "en-US")).toBe("(1,234.50)");
    expect(formatBookNumber(5, "[$€-x-euro2] #,##0.00", "es-AR")).toBe("€ 5,00");
    expect(formatBookNumber(0, '#,##0;-#,##0;"-"', "es-AR")).toBe("-");
    expect(formatBookNumber(1234567, "#,##0,", "en-US")).toBe("1,235");
    expect(formatBookNumber(123, "00000", "en-US")).toBe("00123");
    expect(formatBookNumber(123456789, "000-00-0000", "en-US")).toBe("123-45-6789");
    expect(formatBookNumber(0.5, "#.00", "en-US")).toBe(".50");
    expect(formatBookNumber(12345.678, "0.00E+00", "es-AR")).toBe("1,23E+04");
    expect(formatBookNumber(1234.56, '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)', "en-US")).toBe("1,234.56");
  });

  it("shows general numbers without float noise", () => {
    expect(formatBookNumber(0.30000000000000004, "General", "es-AR")).toBe("0,3");
    expect(formatBookNumber(1234.56, "General", "es-PE")).toBe("1234.56");
    expect(formatBookNumber(-7, "General", "es-PE")).toBe("-7");
    expect(formatBookNumber(1e20, "General", "en-US")).toBe("1E+20");
  });

  it("tells dates, times and numbers apart", () => {
    expect(formatKind("dd/mm/yyyy")).toBe("date");
    expect(formatKind("mm-dd-yy")).toBe("date");
    expect(formatKind("dd/mm/yyyy hh:mm")).toBe("datetime");
    expect(formatKind("h:mm AM/PM")).toBe("time");
    expect(formatKind("mm:ss")).toBe("time");
    expect(formatKind("[h]:mm:ss")).toBe("time");
    expect(formatKind("0.0%")).toBe("number");
    expect(formatKind('"S/" #,##0.00')).toBe("number");
    expect(formatKind("General")).toBe("general");
    expect(formatKind("@")).toBe("text");
  });
});

describe("writeXlsx with number formats", () => {
  it("writes each format once and reads it back", () => {
    const bytes = writeXlsx([
      {
        name: "Datos",
        columns: [
          { header: "Fecha", kind: "text", width: 12 },
          { header: "Monto", kind: "text", width: 12 },
          { header: "Margen", kind: "text", width: 12 },
        ],
        rows: [
          [{ value: 46096, format: "dd/mm/yyyy" }, { value: 1234.56, format: '"S/ "#,##0.00' }, { value: 0.153, format: "0.0%" }],
          [{ value: 46024, format: "dd/mm/yyyy" }, { value: 8.9, format: "0.00" }, "—"],
        ],
      },
    ]);
    const styles = strFromU8(unzipSync(bytes)["xl/styles.xml"]);
    expect(styles).toContain('<numFmt numFmtId="166" formatCode="dd/mm/yyyy"/>');
    expect(styles).toContain('<numFmt numFmtId="167" formatCode="&quot;S/ &quot;#,##0.00"/>');
    expect(styles).not.toContain('formatCode="0.0%"/><numFmt');
    expect(styles).toContain('<cellXfs count="8">');
    const [sheet] = readWorkbook(bytes).sheets;
    expect(sheet.rows[1]).toEqual([
      { type: "number", value: 46096, format: "dd/mm/yyyy", raw: "46096" },
      { type: "number", value: 1234.56, format: '"S/ "#,##0.00', raw: "1234.56" },
      { type: "number", value: 0.153, format: "0.0%", raw: "0.153" },
    ]);
    expect(sheet.rows[2][1]).toEqual({ type: "number", value: 8.9, format: "0.00", raw: "8.9" });
    expect(sheet.rows[2][2]).toEqual({ type: "text", value: "—" });
  });
});
