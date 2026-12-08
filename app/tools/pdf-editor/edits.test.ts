import * as mupdf from "mupdf";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { faceOf, readLines } from "~/lib/mupdf/lines";
import { redactPdf } from "~/lib/mupdf/redact";
import { extractText } from "~/lib/mupdf/text";
import { editOf, uneditedLines, uprightTurn, viewLines } from "./edits";
import { type Annotation, emptyMeta, exportEditedPdf, type PageItem, type TextAnnotation, zeroCrop } from "./logic";

type Crop = [number, number, number, number];

const yellow = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4/58BAAT/Af9dfQKHAAAAAElFTkSuQmCC";

function base(rotation = 0): PageItem {
  return { id: "p0", source: { kind: "base", pageIndex: 0 }, rotation, crop: zeroCrop };
}

async function letterPdf({ rotation = 0, crop, turned = false }: { rotation?: number; crop?: Crop; turned?: boolean } = {}) {
  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const page = doc.addPage([600, 800]);
  page.setRotation(degrees(rotation));
  const write = (text: string, x: number, y: number, size = 12, font = helvetica, color = rgb(0, 0, 0)) =>
    turned ? page.drawText(text, { x: 800 - y, y: x, size, font, color, rotate: degrees(90) }) : page.drawText(text, { x, y, size, font, color });
  write("Titulo en Times", 50, 740, 20, bold, rgb(0.8, 0.1, 0.1));
  write("Linea de arriba", 50, 700);
  write("Precio: 100 soles", 50, 686);
  write("Linea de abajo", 50, 672);
  write("Columna derecha", 400, 686);
  if (crop) page.setCropBox(...crop);
  return doc.save();
}

async function glyphsOf(bytes: Uint8Array) {
  const document = mupdf.Document.openDocument(bytes, "application/pdf");
  const found: { char: string; x: number; y: number }[] = [];
  const text = document.loadPage(0).toStructuredText("preserve-whitespace");
  text.walk({ onChar: (char, origin) => found.push({ char, x: origin[0], y: origin[1] }) });
  text.destroy();
  document.destroy();
  return found;
}

async function startOf(bytes: Uint8Array, needle: string) {
  const glyphs = await glyphsOf(bytes);
  const text = glyphs.map((glyph) => glyph.char).join("");
  const at = text.indexOf(needle);
  return at < 0 ? null : glyphs[at];
}

async function editLine(bytes: Uint8Array, wanted: string, rotation: number, size: { width: number; height: number }) {
  const lines = viewLines(await readLines(bytes, 0), rotation);
  const line = lines.find((item) => item.line.text === wanted);
  if (!line) throw new Error(`no line ${wanted} in ${lines.map((item) => item.line.text).join(" | ")}`);
  return editOf(line, "p0", size);
}

async function exported(bytes: Uint8Array, annotations: Annotation[], rotation = 0) {
  return exportEditedPdf({ baseBytes: bytes, pages: [base(rotation)], annotations, meta: emptyMeta, redact: redactPdf });
}

describe("pdf-editor text edits", () => {
  it("reads each line with its font, size and color", async () => {
    const found = await readLines(await letterPdf(), 0);
    expect(found.scanned).toBe(false);
    expect(found.lines.map((line) => line.text)).toEqual(expect.arrayContaining(["Titulo en Times", "Linea de arriba", "Precio: 100 soles", "Linea de abajo", "Columna derecha"]));
    const title = found.lines.find((line) => line.text === "Titulo en Times");
    expect(title).toMatchObject({ family: "serif", bold: true, italic: false, similar: true, size: 20, color: "#cc1a1a", background: "#ffffff", overImage: false });
    expect(found.lines.find((line) => line.text === "Precio: 100 soles")).toMatchObject({ family: "sans", bold: false, size: 12, color: "#000000" });
  });

  it("replaces the edited line where it was and keeps the lines around it", async () => {
    const bytes = await letterPdf();
    const edit = { ...(await editLine(bytes, "Precio: 100 soles", 0, { width: 600, height: 800 })), text: "Precio: 120 soles" };
    const result = await exported(bytes, [edit]);
    const [text] = await extractText(result);
    expect(text).toContain("Precio: 120 soles");
    expect(text).not.toContain("100");
    for (const kept of ["Titulo en Times", "Linea de arriba", "Linea de abajo", "Columna derecha"]) expect(text).toContain(kept);
    const start = await startOf(result, "Precio: 120");
    expect(start?.x).toBeCloseTo(50, 0);
    expect(start?.y).toBeCloseTo(800 - 686, 0);
  });

  it("reads words placed apart as one line with spaces", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([600, 800]);
    let x = 50;
    for (const word of ["Total", "a", "pagar"]) {
      page.drawText(word, { x, y: 600, size: 12, font });
      x += font.widthOfTextAtSize(word, 12) + 4;
    }
    const found = await readLines(await doc.save(), 0);
    expect(found.lines.map((line) => line.text)).toEqual(["Total a pagar"]);
  });

  it("edits two lines next to each other and keeps the rest", async () => {
    const bytes = await letterPdf();
    const size = { width: 600, height: 800 };
    const upper = { ...(await editLine(bytes, "Linea de arriba", 0, size)), text: "Primera linea" };
    const middle = { ...(await editLine(bytes, "Precio: 100 soles", 0, size)), text: "Precio: 80 soles" };
    const [text] = await extractText(await exported(bytes, [upper, middle]));
    expect(text).toContain("Primera linea");
    expect(text).toContain("Precio: 80 soles");
    expect(text).not.toContain("arriba");
    expect(text).not.toContain("100");
    for (const kept of ["Titulo en Times", "Linea de abajo", "Columna derecha"]) expect(text).toContain(kept);
  });

  it("edits a line and redacts a box on the same page", async () => {
    const bytes = await letterPdf();
    const edit = { ...(await editLine(bytes, "Precio: 100 soles", 0, { width: 600, height: 800 })), text: "Precio: 90 soles" };
    const hidden: Annotation = { id: "r", kind: "redact", pageId: "p0", x: 390 / 600, y: (800 - 700) / 800, width: 120 / 600, height: 24 / 800, color: "#000000" };
    const [text] = await extractText(await exported(bytes, [edit, hidden]));
    expect(text).toContain("Precio: 90 soles");
    expect(text).not.toContain("100");
    expect(text).not.toContain("Columna");
    for (const kept of ["Linea de arriba", "Linea de abajo"]) expect(text).toContain(kept);
  });

  it("deletes a line when its text is left empty", async () => {
    const bytes = await letterPdf();
    const edit = { ...(await editLine(bytes, "Linea de arriba", 0, { width: 600, height: 800 })), text: "" };
    const [text] = await extractText(await exported(bytes, [edit]));
    expect(text).not.toContain("Linea de arriba");
    expect(text).toContain("Precio: 100 soles");
    expect(text).toContain("Titulo en Times");
  });

  it.each([
    { name: "a page turned in the file", rotation: 90, turned: true, user: 0, width: 800, height: 600, start: { x: 50, y: 114 } },
    { name: "a page turned in the file and back in the editor", rotation: 90, turned: false, user: 270, width: 600, height: 800, start: { x: 50, y: 114 } },
  ])("edits text on $name", async ({ rotation, turned, user, width, height, start }) => {
    const bytes = await letterPdf({ rotation, turned });
    const edit = { ...(await editLine(bytes, "Precio: 100 soles", user, { width, height })), text: "Precio: 99 soles" };
    const result = await exported(bytes, [edit], user);
    const [text] = await extractText(result);
    expect(text).toContain("Precio: 99 soles");
    expect(text).not.toContain("100");
    for (const kept of ["Linea de arriba", "Linea de abajo", "Columna derecha"]) expect(text).toContain(kept);
    const after = await startOf(result, "Precio: 99");
    expect(after?.x).toBeCloseTo(start.x, 0);
    expect(after?.y).toBeCloseTo(start.y, 0);
  });

  it("does not offer lines that read upside down or sideways", async () => {
    const found = await readLines(await letterPdf(), 0);
    expect(viewLines(found, 0)).toHaveLength(found.lines.length);
    expect(viewLines(found, 90)).toEqual([]);
    expect(viewLines(found, 180)).toEqual([]);
  });

  it("finds the turn that makes sideways text read across", async () => {
    expect(uprightTurn(await readLines(await letterPdf(), 0), 0)).toBe(0);
    const sideways = await readLines(await letterPdf({ rotation: 90 }), 0);
    expect(viewLines(sideways, 0)).toEqual([]);
    expect(uprightTurn(sideways, 0)).toBe(270);
    expect(uprightTurn(sideways, 90)).toBe(180);
  });

  it("edits text on a cropped page", async () => {
    const bytes = await letterPdf({ crop: [30, 40, 540, 720] });
    const edit = { ...(await editLine(bytes, "Precio: 100 soles", 0, { width: 540, height: 720 })), text: "Precio: 150 soles" };
    const result = await exported(bytes, [edit]);
    const [text] = await extractText(result);
    expect(text).toContain("Precio: 150 soles");
    expect(text).not.toContain("100");
    expect(text).toContain("Columna derecha");
    expect((await startOf(result, "Precio: 150"))?.x).toBeCloseTo((await startOf(bytes, "Precio: 100"))?.x ?? Number.NaN, 0);
  });

  it("covers text that sits on a picture with the color around it", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([600, 800]);
    page.drawImage(await doc.embedPng(yellow), { x: 0, y: 0, width: 600, height: 800 });
    page.drawText("Sobre la foto", { x: 50, y: 600, size: 16, font });
    page.drawText("Otra linea", { x: 50, y: 560, size: 16, font });
    const bytes = await doc.save();
    const found = await readLines(bytes, 0);
    const line = found.lines.find((item) => item.text === "Sobre la foto");
    expect(line).toMatchObject({ overImage: true, background: "#ffff00" });
    const edit = { ...(await editLine(bytes, "Sobre la foto", 0, { width: 600, height: 800 })), text: "Nuevo" };
    const result = await exported(bytes, [edit]);
    const [text] = await extractText(result);
    expect(text).toContain("Nuevo");
    expect(text).not.toContain("Sobre la foto");
    expect(text).toContain("Otra linea");
    const document = mupdf.Document.openDocument(result, "application/pdf");
    const pixmap = document.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false);
    const at = (Math.round(800 - 600 - 4) * pixmap.getWidth() + 150) * 3;
    expect(Array.from(pixmap.getPixels().slice(at, at + 3))).toEqual([255, 255, 0]);
    document.destroy();
  });

  it("says a page with only a picture looks scanned", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]).drawImage(await doc.embedPng(yellow), { x: 0, y: 0, width: 600, height: 800 });
    expect(await readLines(await doc.save(), 0)).toMatchObject({ scanned: true, lines: [] });
    const blank = await PDFDocument.create();
    blank.addPage([600, 800]);
    expect(await readLines(await blank.save(), 0)).toMatchObject({ scanned: false, lines: [] });
  });

  it.each([
    { name: "TimesNewRomanPS-BoldItalicMT", flags: {}, face: { family: "serif", bold: true, italic: true, similar: true } },
    { name: "ABCDEF+Arial-BoldMT", flags: {}, face: { family: "sans", bold: true, italic: false, similar: true } },
    { name: "CourierNewPSMT", flags: {}, face: { family: "mono", bold: false, italic: false, similar: true } },
    { name: "Calibri", flags: { serif: true }, face: { family: "sans", bold: false, italic: false, similar: false } },
    { name: "Georgia-Italic", flags: {}, face: { family: "serif", bold: false, italic: true, similar: false } },
    { name: "F1", flags: { serif: true, bold: true }, face: { family: "serif", bold: true, italic: false, similar: false } },
  ])("picks the closest standard font for $name", ({ name, flags, face }) => {
    expect(faceOf(name, { mono: false, serif: false, bold: false, italic: false, ...flags })).toEqual(face);
  });

  it("hides lines that already have an edit", async () => {
    const bytes = await letterPdf();
    const lines = viewLines(await readLines(bytes, 0), 0);
    const edit: TextAnnotation = await editLine(bytes, "Linea de abajo", 0, { width: 600, height: 800 });
    const left = uneditedLines(lines, [edit]).map((line) => line.line.text);
    expect(left).not.toContain("Linea de abajo");
    expect(left).toContain("Precio: 100 soles");
    expect(left).toContain("Linea de arriba");
  });
});
