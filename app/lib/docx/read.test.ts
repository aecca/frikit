import { describe, expect, it } from "vitest";
import type { Block, Paragraph, Table, TextRun } from "./model";
import { readDocx } from "./read";
import { cell, field, p, r, sampleDocx, section } from "./sample";

const a4 = section(11906, 16838, 1440);

const styles = `
<w:docDefaults>
  <w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>
  <w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="0"/></w:pPr><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" w:hAnsiTheme="majorHAnsi"/><w:b/><w:sz w:val="32"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Grid"><w:name w:val="Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
  <w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:color="000000"/><w:insideH w:val="single" w:sz="8" w:color="FF0000"/><w:insideV w:val="dashed" w:sz="4" w:color="00FF00"/></w:tblBorders></w:tblPr>
  <w:tblStylePr w:type="firstRow"><w:rPr><w:b/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="1F3864"/></w:tcPr></w:tblStylePr>
</w:style>`;

const numbering = `
<w:abstractNum w:abstractNumId="0">
  <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>
  <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl>
</w:abstractNum>
<w:abstractNum w:abstractNumId="1">
  <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#61623;"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol"/></w:rPr></w:lvl>
</w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>`;

const theme = { major: "Calibri Light", minor: "Calibri" };

function read(body: string, extra: Partial<Parameters<typeof sampleDocx>[0]> = {}) {
  return readDocx(sampleDocx({ body, styles, numbering, theme, ...extra }));
}

function paragraphs(blocks: Block[]) {
  return blocks.filter((block): block is Paragraph => block.kind === "paragraph");
}

function textOf(paragraph: Paragraph) {
  return paragraph.runs.map((run) => (run.kind === "text" ? run.text : run.kind === "tab" ? "\t" : run.kind === "break" ? "\n" : "")).join("");
}

function anchorPicture(offsetX: number, offsetY: number, wrap: string, extra = "") {
  return `<w:r><w:drawing><wp:anchor distT="0" distB="76200" distL="114300" distR="114300" simplePos="0" relativeHeight="1" behindDoc="${wrap === "behind" ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/>
    <wp:positionH relativeFrom="page"><wp:posOffset>${offsetX * 12700}</wp:posOffset></wp:positionH>
    <wp:positionV relativeFrom="paragraph"><wp:posOffset>${offsetY * 12700}</wp:posOffset></wp:positionV>
    <wp:extent cx="${100 * 12700}" cy="${50 * 12700}"/>
    ${wrap === "square" ? '<wp:wrapSquare wrapText="bothSides"/>' : "<wp:wrapNone/>"}
    <wp:docPr id="1" name="Imagen"/>
    <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="image1"/>${extra}</pic:blipFill></pic:pic></a:graphicData></a:graphic>
  </wp:anchor></w:drawing></w:r>`;
}

const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));

describe("readDocx", () => {
  it("resolves styles, theme fonts and Word spacing", () => {
    const word = read(`${p(r("Resumen"), '<w:pStyle w:val="Heading1"/>')}${p(r("Texto normal"))}${p(r("Directo", '<w:i/><w:sz w:val="18"/>'), '<w:spacing w:before="120" w:line="360" w:lineRule="exact"/>')}${a4}`);
    const [heading, normal, direct] = paragraphs(word.sections[0].blocks);
    expect(heading.font).toMatchObject({ name: "Calibri Light", size: 16, bold: true });
    expect(heading).toMatchObject({ before: 12, after: 0, keepNext: true, line: { rule: "auto", value: 259 / 240 } });
    expect(normal.font).toMatchObject({ name: "Calibri", size: 11, bold: false });
    expect(normal).toMatchObject({ before: 0, after: 8, keepNext: false });
    expect(direct).toMatchObject({ before: 6, after: 8, line: { rule: "exact", value: 18 } });
    expect((direct.runs[0] as TextRun).font).toMatchObject({ size: 9, italic: true });
    expect(word.size).toBe(11);
  });

  it("numbers lists by level and maps Symbol bullets", () => {
    const item = (text: string, id: number, level = 0) => p(r(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`);
    const word = read(`${item("Uno", 1)}${item("Dos", 1)}${item("Detalle", 1, 1)}${item("Otro detalle", 1, 1)}${item("Tres", 1)}${item("Viñeta", 2)}${a4}`);
    const markers = paragraphs(word.sections[0].blocks).map((paragraph) => paragraph.marker?.text);
    expect(markers).toEqual(["1.", "2.", "a)", "b)", "3.", "•"]);
    const [first, , detail] = paragraphs(word.sections[0].blocks);
    expect(first).toMatchObject({ left: 36, firstLine: -18 });
    expect(detail).toMatchObject({ left: 72, firstLine: -18 });
  });

  it("reads merged cells, table style borders and header shading", () => {
    const grid = '<w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>';
    const rows = [
      `<w:tr>${cell(p(r("Producto")), 6000, '<w:gridSpan w:val="2"/>')}${cell(p(r("Precio")), 3000)}</w:tr>`,
      `<w:tr>${cell(p(r("Zona norte")), 3000, '<w:vMerge w:val="restart"/>')}${cell(p(r("Arroz")), 3000)}${cell(p(r("S/ 4.50")), 3000)}</w:tr>`,
      `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="400"/></w:trPr>${cell(p(""), 3000, "<w:vMerge/>")}${cell(p(r("Azúcar")), 3000)}${cell(p(r("S/ 3.80")), 3000)}</w:tr>`,
    ];
    const word = read(`<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="9000" w:type="dxa"/><w:tblLook w:firstRow="1" w:noHBand="1"/></w:tblPr>${grid}${rows.join("")}</w:tbl>${p("")}${a4}`);
    const table = word.sections[0].blocks[0] as Table;
    expect(table.columns).toEqual([150, 150, 150]);
    expect(table.rows.map((row) => row.cells.map((item) => [item.span, item.rowSpan]))).toEqual([
      [
        [2, 1],
        [1, 1],
      ],
      [
        [1, 2],
        [1, 1],
        [1, 1],
      ],
      [
        [1, 1],
        [1, 1],
      ],
    ]);
    expect(table.rows[2]).toMatchObject({ whole: true, height: 20 });
    const [header, price] = table.rows[0].cells;
    expect(header.shade).toBe("1f3864");
    expect((paragraphs(header.blocks)[0].runs[0] as TextRun).font.bold).toBe(true);
    expect(header.borders.top).toMatchObject({ width: 0.5, style: "solid", color: "000000" });
    expect(header.borders.bottom).toMatchObject({ width: 1, color: "ff0000" });
    expect(header.borders.right).toMatchObject({ style: "dashed", color: "00ff00" });
    expect(price.borders.right).toBeUndefined();
    expect(table.rows[1].cells[1].shade).toBeUndefined();
    expect(paragraphs(table.rows[1].cells[1].blocks)[0]).toMatchObject({ after: 0, line: { rule: "auto", value: 1 } });
  });

  it("splits sections, keeps landscape pages and reads headers with fields", () => {
    const header = p(r("Informe"));
    const footer = p(`${r("Página ")}${field("PAGE", "1")}${r(" de ")}${field("NUMPAGES", "3")}`);
    const first = p(r("Portada"));
    const references = '<w:headerReference w:type="default" r:id="header1"/><w:footerReference w:type="default" r:id="footer1"/><w:headerReference w:type="first" r:id="header2"/>';
    const body = `${p(r("Vertical"), section(11906, 16838, 1440, `${references}<w:titlePg/>`))}${p(r("Horizontal"))}${section(16838, 11906, 1080)}`;
    const word = read(body, { headers: { header1: header, header2: first }, footers: { footer1: footer } });
    expect(word.sections.map((item) => [item.width, item.height])).toEqual([
      [595.3, 841.9],
      [841.9, 595.3],
    ]);
    const [portrait, landscape] = word.sections;
    expect(portrait.titlePage).toBe(true);
    expect(textOf(paragraphs(portrait.firstHeader ?? [])[0])).toBe("Portada");
    expect(textOf(paragraphs(portrait.header ?? [])[0])).toBe("Informe");
    const fields = paragraphs(portrait.footer ?? [])[0].runs.filter((run): run is TextRun => run.kind === "text" && run.field !== undefined);
    expect(fields.map((run) => run.field)).toEqual(["page", "pages"]);
    expect(landscape.margins.left).toBe(54);
    expect(paragraphs(landscape.blocks).map(textOf)).toEqual(["Horizontal"]);
  });

  it("places floating pictures as anchors or as their own line", () => {
    const behind = p(`${anchorPicture(40, 10, "none")}${r("Texto junto a la imagen")}`);
    const wrapped = p(`${anchorPicture(72, 12, "square", '<a:srcRect l="10000" t="0" r="20000" b="5000"/>')}${r("Texto envuelto")}`);
    const word = read(`${behind}${wrapped}${a4}`, { media: { "image1.png": png } });
    const [first, figure, second] = word.sections[0].blocks;
    expect(first.kind).toBe("paragraph");
    expect((first as Paragraph).anchors?.[0]).toMatchObject({ x: { from: "page", offset: 40 }, y: { from: "paragraph", offset: 10 }, behind: false });
    expect(figure).toMatchObject({ kind: "figure", x: { from: "page", offset: 72 }, before: 12, after: 6 });
    expect(figure.kind === "figure" && figure.image).toMatchObject({ width: 100, height: 50, type: "png", crop: [0.1, 0, 0.2, 0.05] });
    expect(textOf(second as Paragraph)).toBe("Texto envuelto");
  });

  it("numbers footnotes and adds their text at the end", () => {
    const footnotes = `<w:footnote w:type="separator" w:id="-1">${p("<w:r><w:separator/></w:r>")}</w:footnote><w:footnote w:id="1">${p(`<w:r><w:footnoteRef/></w:r>${r(" Fuente: INEI.")}`)}</w:footnote>`;
    const word = read(`${p(`${r("Ventas")}<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="1"/></w:r>${r(" crecieron.")}`)}${a4}`, { footnotes });
    const blocks = paragraphs(word.sections[0].blocks);
    expect(textOf(blocks[0])).toBe("Ventas1 crecieron.");
    expect(blocks[0].runs.find((run) => run.kind === "text" && run.text === "1")).toMatchObject({ script: "super" });
    expect(textOf(blocks[blocks.length - 1])).toContain("Fuente: INEI.");
  });

  it("breaks pages inside a paragraph and keeps tab leaders", () => {
    const tabs = '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9026"/></w:tabs>';
    const word = read(`${p(`${r("Antes")}<w:r><w:br w:type="page"/></w:r>${r("Después")}`)}${p(`${r("Capítulo 1")}<w:r><w:tab/></w:r>${r("4")}`, tabs)}${a4}`);
    const blocks = word.sections[0].blocks;
    expect(blocks.map((block) => block.kind)).toEqual(["paragraph", "pageBreak", "paragraph", "paragraph"]);
    expect(textOf(blocks[0] as Paragraph)).toBe("Antes");
    expect(textOf(blocks[2] as Paragraph)).toBe("Después");
    expect((blocks[3] as Paragraph).tabs).toEqual([{ at: 451.3, align: "right", leader: "." }]);
  });

  it("reads frames placed on the page and leaves drop caps in the text", () => {
    const placed = p(r("Sello"), '<w:framePr w:w="2880" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="7200" w:y="1440"/>');
    const aligned = p(r("7"), '<w:framePr w:wrap="around" w:vAnchor="text" w:hAnchor="margin" w:xAlign="right" w:y="1"/>');
    const drop = p(r("E"), '<w:framePr w:dropCap="drop" w:lines="3" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/>');
    const word = read(`${placed}${aligned}${drop}${p(r("ra una vez"))}${a4}`);
    const [first, second, third] = paragraphs(word.sections[0].blocks);
    expect(first.frame).toEqual({ x: { from: "page", offset: 360 }, y: { from: "page", offset: 72 }, width: 144 });
    expect(second.frame).toEqual({ x: { from: "margin", offset: 0, align: "right" }, y: { from: "paragraph", offset: 0.05 } });
    expect(third.frame).toBeUndefined();
  });

  it("refuses files that are not Word documents", () => {
    expect(() => readDocx(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => readDocx(sampleDocx({ body: "" }).slice(0, 40))).toThrow();
  });
});
