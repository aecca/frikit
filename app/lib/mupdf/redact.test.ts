import * as mupdf from "mupdf";
import {
  beginText,
  degrees,
  endText,
  moveText,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFString,
  rgb,
  setFontAndSize,
  setTextRenderingMode,
  showText,
  StandardFonts,
  TextRenderingMode,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { redactPdf } from "./redact";
import { extractText } from "./text";

const red = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==";

async function invoice() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([600, 800]);
  page.drawText("Nombre: Juana Perez", { x: 50, y: 700, size: 12, font });
  page.drawText("DNI 44556677", { x: 50, y: 686, size: 12, font });
  page.drawText("Total: S/ 100", { x: 50, y: 672, size: 12, font });
  const key = page.node.newFontDictionary("Hidden", font.ref);
  page.pushOperators(
    beginText(),
    setFontAndSize(key, 12),
    setTextRenderingMode(TextRenderingMode.Invisible),
    moveText(300, 686),
    showText(font.encodeText("Clave 9876")),
    endText(),
  );
  page.drawImage(await document.embedPng(Uint8Array.from(atob(red), (c) => c.charCodeAt(0))), { x: 300, y: 400, width: 100, height: 100 });
  page.drawRectangle({ x: 50, y: 300, width: 60, height: 20, color: rgb(0, 0.4, 0.8) });
  page.drawRectangle({ x: 150, y: 300, width: 200, height: 20, color: rgb(0, 0.4, 0.8) });
  const link = (uri: string, rect: number[]) =>
    document.context.register(
      document.context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(uri) } }),
    );
  page.node.addAnnot(link("https://example.com/dni", [80, 684, 130, 698]));
  page.node.addAnnot(link("https://example.com/total", [50, 670, 120, 684]));
  const form = document.getForm();
  const name = form.createTextField("nombre");
  name.setText("Juana Perez");
  name.addToPage(page, { x: 50, y: 550, width: 200, height: 22 });
  const city = form.createTextField("ciudad");
  city.setText("Arequipa");
  city.addToPage(page, { x: 50, y: 500, width: 200, height: 22 });
  return document.save();
}

function frame(x0: number, top: number, x1: number, bottom: number) {
  return { x: x0 / 600, y: (800 - top) / 800, width: (x1 - x0) / 600, height: (top - bottom) / 800 };
}

function open(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  return document;
}

function links(data: Uint8Array) {
  const document = open(data);
  const uris = document.loadPage(0).getLinks().map((link) => link.getURI());
  document.destroy();
  return uris;
}

function imagePixels(data: Uint8Array) {
  const document = open(data);
  const page = document.loadPage(0);
  const samples: number[][] = [];
  const text = page.toStructuredText("preserve-images");
  text.walk({
    onImageBlock(_bbox, _transform, image) {
      const pixmap = image.toPixmap();
      const pixels = pixmap.getPixels();
      const n = pixmap.getNumberOfComponents() + (pixmap.getAlpha() ? 1 : 0);
      const at = (x: number, y: number) => Array.from(pixels.slice((y * pixmap.getWidth() + x) * n, (y * pixmap.getWidth() + x) * n + 3));
      samples.push(at(0, 0), at(pixmap.getWidth() - 1, pixmap.getHeight() - 1));
    },
  });
  document.destroy();
  return samples;
}

function bluePaths(data: Uint8Array) {
  const document = open(data);
  let count = 0;
  const device = new mupdf.Device({
    fillPath(_path, _evenOdd, _ctm, _colorspace, color) {
      if (color.length === 3 && Math.abs(color[2] - 0.8) < 0.01) count += 1;
    },
  });
  document.loadPage(0).runPageContents(device, mupdf.Matrix.identity);
  device.close();
  document.destroy();
  return count;
}

function colorAt(data: Uint8Array, x: number, top: number) {
  const document = open(data);
  const pixmap = document.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, false);
  const pixels = pixmap.getPixels();
  const index = (Math.round(800 - top) * pixmap.getWidth() + Math.round(x)) * 3;
  const color = Array.from(pixels.slice(index, index + 3));
  document.destroy();
  return color;
}

describe("redactPdf", () => {
  it("removes only the characters under the box, even when it grazes the lines around it", async () => {
    const redacted = await redactPdf(await invoice(), [{ page: 0, ...frame(76, 699, 140, 683) }]);
    const [text] = await extractText(redacted);
    expect(text).not.toContain("44556677");
    expect(text).toContain("Nombre: Juana Perez");
    expect(text).toContain("DNI");
    expect(text).toContain("Total: S/ 100");
    expect(colorAt(redacted, 100, 690)).toEqual([0, 0, 0]);
  });

  it("removes invisible text, links and form fields under the box and keeps the rest", async () => {
    const redacted = await redactPdf(await invoice(), [
      { page: 0, ...frame(290, 700, 400, 680) },
      { page: 0, ...frame(76, 699, 140, 685) },
      { page: 0, ...frame(40, 576, 260, 546) },
    ]);
    const [text] = await extractText(redacted);
    expect(text).not.toContain("9876");
    expect(links(redacted)).toEqual(["https://example.com/total"]);
    const form = (await PDFDocument.load(redacted)).getForm();
    expect(form.getFields().map((field) => field.getName())).toEqual(["ciudad"]);
    expect(form.getTextField("ciudad").getText()).toBe("Arequipa");
  });

  it("blanks the covered pixels of an image and keeps the rest of it", async () => {
    const redacted = await redactPdf(await invoice(), [{ page: 0, ...frame(290, 510, 350, 450) }]);
    const [covered, kept] = imagePixels(redacted);
    expect(covered).not.toEqual([255, 0, 0]);
    expect(kept).toEqual([255, 0, 0]);
    expect(colorAt(redacted, 380, 420)).toEqual([255, 0, 0]);
  });

  it("removes vector shapes fully under the box and keeps the ones it only crosses", async () => {
    const redacted = await redactPdf(await invoice(), [{ page: 0, ...frame(45, 325, 160, 295) }]);
    expect(bluePaths(await invoice())).toBe(2);
    expect(bluePaths(redacted)).toBe(1);
    expect(colorAt(redacted, 80, 310)).toEqual([0, 0, 0]);
    expect(colorAt(redacted, 250, 310)).toEqual([0, 102, 204]);
  });

  it("uses the page as it is shown when the page is rotated", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const page = document.addPage([600, 800]);
    page.setRotation(degrees(90));
    page.drawText("Secreto", { x: 50, y: 100, size: 12, font });
    page.drawText("Visible", { x: 400, y: 600, size: 12, font });
    const shown = { x: 96 / 800, y: 45 / 600, width: 24 / 800, height: 60 / 600 };
    const [text] = await extractText(await redactPdf(await document.save(), [{ page: 0, ...shown }]));
    expect(text).not.toContain("Secreto");
    expect(text).toContain("Visible");
  });

  it("removes links under the box from the structure tree too", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const page = document.addPage([600, 800]);
    page.drawText("Sitio privado", { x: 50, y: 700, size: 12, font });
    page.drawText("Sitio publico", { x: 50, y: 600, size: 12, font });
    const context = document.context;
    const root = context.nextRef();
    const tagged = (uri: string, rect: number[], key: number) => {
      const link = context.register(
        context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], StructParent: key, A: { Type: "Action", S: "URI", URI: PDFString.of(uri) } }),
      );
      page.node.addAnnot(link);
      return context.register(context.obj({ Type: "StructElem", S: "Link", P: root, Pg: page.ref, K: [context.obj({ Type: "OBJR", Obj: link, Pg: page.ref })] }));
    };
    const hidden = tagged("https://example.com/privado", [50, 696, 130, 712], 0);
    const shown = tagged("https://example.com/publico", [50, 596, 130, 612], 1);
    context.assign(root, context.obj({ Type: "StructTreeRoot", K: [hidden, shown], ParentTree: { Nums: [0, hidden, 1, shown] }, ParentTreeNextKey: 2 }));
    document.catalog.set(PDFName.of("StructTreeRoot"), root);
    document.catalog.set(PDFName.of("MarkInfo"), context.obj({ Marked: true }));

    const redacted = await redactPdf(await document.save(), [{ page: 0, ...frame(40, 716, 140, 690) }]);
    expect(links(redacted)).toEqual(["https://example.com/publico"]);
    const loaded = await PDFDocument.load(redacted);
    const objects = loaded.context.enumerateIndirectObjects().map(([, object]) => object.toString());
    expect(objects.some((text) => text.includes("example.com/privado"))).toBe(false);
    expect(objects.some((text) => text.includes("example.com/publico"))).toBe(true);
    const tree = loaded.catalog.lookup(PDFName.of("StructTreeRoot"), PDFDict);
    const nums = tree.lookup(PDFName.of("ParentTree"), PDFDict).lookup(PDFName.of("Nums"), PDFArray);
    expect(nums.asArray().filter((_item, index) => index % 2 === 0).map(String)).toEqual(["1"]);
  });

  it("leaves pages without boxes untouched", async () => {
    const original = await invoice();
    const [text] = await extractText(await redactPdf(original, [{ page: 3, x: 0, y: 0, width: 1, height: 1 }]));
    expect(text).toContain("44556677");
  });
});
