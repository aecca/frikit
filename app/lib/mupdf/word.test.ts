import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { readWordSource, type SourcePage } from "./word";

function textOf(page: SourcePage) {
  return page.lines.map((line) => line.spans.map((span) => span.text).join("")).join("\n");
}

describe("readWordSource", () => {
  it("keeps what was typed into the form fields", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([400, 400]);
    page.drawText("Nombre completo", { x: 40, y: 340, size: 12, font: await document.embedFont(StandardFonts.Helvetica) });
    const form = document.getForm();
    const name = form.createTextField("nombre");
    name.addToPage(page, { x: 40, y: 300, width: 300, height: 24 });
    name.setText("Ana Torres Vega");
    const region = form.createDropdown("departamento");
    region.addOptions(["Arequipa", "Cusco"]);
    region.addToPage(page, { x: 40, y: 250, width: 200, height: 24 });
    region.select("Cusco");
    const [read] = (await readWordSource(await document.save())).pages;
    expect(textOf(read)).toContain("Nombre completo");
    expect(textOf(read)).toContain("Ana Torres Vega");
    expect(textOf(read)).toContain("Cusco");
  });

  it("measures the text from the top left corner of a page that does not start at zero", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([612, 792]);
    page.setMediaBox(100, 200, 612, 792);
    page.drawText("Esquina", { x: 150, y: 900, size: 12, font: await document.embedFont(StandardFonts.Helvetica) });
    const [read] = (await readWordSource(await document.save())).pages;
    const line = read.lines.find((item) => textOf({ ...read, lines: [item] }).includes("Esquina"));
    expect(read.width).toBe(612);
    expect(Math.abs((line?.box[0] ?? 0) - 50)).toBeLessThan(2);
    expect(Math.abs((line?.spans[0].baseline ?? 0) - 92)).toBeLessThan(2);
  });
});

describe("readWordSource fills", () => {
  it("lightens a fill painted with transparency as it looks over the white page", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([600, 400]);
    page.drawRectangle({ x: 40, y: 300, width: 400, height: 18, color: rgb(0.45, 0.5, 0.54), opacity: 0.25 });
    page.drawText("Freno de estacionamiento electrónico", { x: 44, y: 304, size: 10, font: await document.embedFont(StandardFonts.Helvetica) });
    const [read] = (await readWordSource(await document.save())).pages;
    const light = (color: number) => (0.2126 * ((color >> 16) & 255) + 0.7152 * ((color >> 8) & 255) + 0.0722 * (color & 255)) / 255;
    expect(read.fills.length).toBeGreaterThan(0);
    for (const fill of read.fills) expect(light(fill.color)).toBeGreaterThan(0.8);
  });
});

describe("readWordSource pictures", () => {
  it("keeps a picture with a transparent margin to the part that shows", async () => {
    const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 300, 100], true);
    pixmap.clear();
    const pixels = pixmap.getPixels();
    for (let y = 20; y < 80; y += 1) {
      for (let x = 150; x < 300; x += 1) pixels.set([200, 30, 30, 255], (y * 300 + x) * 4);
    }
    const png = pixmap.asPNG().slice();
    pixmap.destroy();
    const document = await PDFDocument.create();
    const page = document.addPage([600, 400]);
    const font = await document.embedFont(StandardFonts.Helvetica);
    for (let row = 0; row < 8; row += 1) page.drawText(`Fila ${row + 1} de la tabla de equipamiento`, { x: 40, y: 340 - row * 16, size: 10, font });
    page.drawImage(await document.embedPng(png), { x: 250, y: 200, width: 300, height: 100 });
    const [read] = (await readWordSource(await document.save())).pages;
    expect(read.pictures).toHaveLength(1);
    expect(read.pictures[0].box[0]).toBeGreaterThan(390);
  });
});
