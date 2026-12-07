import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { cell, field, p, r, sampleDocx, section } from "~/lib/docx/sample";
import { docxToPdf } from "./docx-pdf";

const a4 = section(11906, 16838, 1440);

const exact = '<w:spacing w:before="0" w:after="0" w:line="400" w:lineRule="exact"/>';

function line(text: string, props = "") {
  return p(r(text), `${exact}${props}`);
}

function pages(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf");
  const result = Array.from({ length: document.countPages() }, (_, index) => {
    const page = document.loadPage(index);
    const text = page.toStructuredText("preserve-images");
    const json = JSON.parse(text.asJSON()) as { blocks: { type: string; bbox: { x: number; y: number; w: number; h: number } }[] };
    const item = { bounds: page.getBounds(), text: text.asText(), images: json.blocks.filter((block) => block.type === "image").map((block) => block.bbox) };
    text.destroy();
    page.destroy();
    return item;
  });
  document.destroy();
  return result;
}

function linesOf(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf");
  const page = document.loadPage(0);
  const text = page.toStructuredText("preserve-whitespace");
  const json = JSON.parse(text.asJSON()) as { blocks: { lines?: { text: string; bbox: { x: number; y: number } }[] }[] };
  const result = new Map(json.blocks.flatMap((block) => block.lines ?? []).map((item) => [item.text.trim(), { x: item.bbox.x, y: item.bbox.y }]));
  text.destroy();
  page.destroy();
  document.destroy();
  return result;
}

const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));

describe("docxToPdf", () => {
  it("keeps page sizes, accents and page numbers", () => {
    const footer = p(`${r("Página ")}${field("PAGE", "1")}${r(" de ")}${field("NUMPAGES", "1")}`);
    const references = '<w:footerReference w:type="default" r:id="footer1"/>';
    const body = [
      line("Año fiscal: 1 500 € — señalización"),
      p(r("Anexo"), section(11906, 16838, 1440, references)),
      line("Tabla horizontal"),
      section(16838, 11906, 1440, references),
    ].join("");
    const result = docxToPdf(sampleDocx({ body, footers: { footer1: footer } }));
    expect(result.pages).toBe(2);
    const [portrait, landscape] = pages(result.data);
    expect(portrait.bounds.map(Math.round)).toEqual([0, 0, 595, 842]);
    expect(landscape.bounds.map(Math.round)).toEqual([0, 0, 842, 595]);
    expect(portrait.text).toContain("Año fiscal: 1 500 € — señalización");
    expect(portrait.text).toContain("Página 1 de 2");
    expect(landscape.text).toContain("Página 2 de 2");
  });

  it("moves a heading to the next page with the paragraph it belongs to", () => {
    const filler = Array.from({ length: 33 }, (_, index) => line(`Relleno ${index + 1}`)).join("");
    const body = `${filler}${line("Conclusiones", "<w:keepNext/>")}${line("El proyecto cerró a tiempo.")}${a4}`;
    const result = docxToPdf(sampleDocx({ body }));
    const [first, second] = pages(result.data);
    expect(first.text).toContain("Relleno 33");
    expect(first.text).not.toContain("Conclusiones");
    expect(second.text.trim().startsWith("Conclusiones")).toBe(true);
  });

  it("splits a long table row across pages like Word", () => {
    const filler = Array.from({ length: 20 }, (_, index) => line(`Relleno ${index + 1}`)).join("");
    const long = Array.from({ length: 30 }, (_, index) => line(`Línea ${index + 1}`)).join("");
    const grid = '<w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="7000"/></w:tblGrid>';
    const borders = '<w:tblBorders><w:top w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders>';
    const table = `<w:tbl><w:tblPr>${borders}</w:tblPr>${grid}<w:tr>${cell(line("Detalle"), 2000)}${cell(long, 7000)}</w:tr></w:tbl>`;
    const result = docxToPdf(sampleDocx({ body: `${filler}${table}${p("")}${a4}` }));
    const [first, second] = pages(result.data);
    expect(first.text).toContain("Detalle");
    expect(first.text).toContain("Línea 1\n");
    expect(second.text).toContain("Línea 30");
  });

  it("draws floating pictures where they are anchored", () => {
    const picture = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
      <wp:simplePos x="0" y="0"/>
      <wp:positionH relativeFrom="page"><wp:posOffset>${300 * 12700}</wp:posOffset></wp:positionH>
      <wp:positionV relativeFrom="page"><wp:posOffset>${400 * 12700}</wp:posOffset></wp:positionV>
      <wp:extent cx="${100 * 12700}" cy="${50 * 12700}"/><wp:wrapNone/><wp:docPr id="1" name="Logo"/>
      <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="image1"/></pic:blipFill></pic:pic></a:graphicData></a:graphic>
    </wp:anchor></w:drawing></w:r>`;
    const result = docxToPdf(sampleDocx({ body: `${p(`${picture}${r("Texto")}`)}${a4}`, media: { "image1.png": png } }));
    const [page] = pages(result.data);
    expect(page.images).toHaveLength(1);
    const [image] = page.images;
    expect([image.x, image.y, image.w, image.h].map(Math.round)).toEqual([300, 400, 100, 50]);
  });

  it("draws framed paragraphs in their place without moving the text", () => {
    const frame = '<w:framePr w:w="2880" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="7200" w:y="8000"/>';
    const body = `${line("Primera")}${line("Sello aprobado", frame)}${line("Segunda")}${a4}`;
    const lines = linesOf(docxToPdf(sampleDocx({ body })).data);
    const stamp = lines.get("Sello aprobado");
    const first = lines.get("Primera");
    const second = lines.get("Segunda");
    expect(stamp && first && second).toBeTruthy();
    expect(stamp!.x).toBeCloseTo(360, 0);
    expect(stamp!.y).toBeGreaterThanOrEqual(400);
    expect(stamp!.y).toBeLessThan(420);
    expect(second!.y - first!.y).toBeCloseTo(20, 0);
  });

  it("lists only the fonts it had to replace", () => {
    const body = `${p(r("Uno", '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'))}${p(r("Dos", '<w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>'))}${p(r("Tres", '<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>'))}${p(r("Cuatro", '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/>'))}${a4}`;
    expect(docxToPdf(sampleDocx({ body })).fonts).toEqual(["Calibri", "Georgia"]);
  });

  it("reports damaged files as broken", () => {
    for (const data of [new Uint8Array([1, 2, 3]), sampleDocx({ body: line("Hola") }).slice(0, 60)]) {
      expect(() => docxToPdf(data)).toThrow(expect.objectContaining({ fault: "broken" }));
    }
  });
});
