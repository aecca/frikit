import * as mupdf from "mupdf";
import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  addWatermark,
  cleanText,
  fitWatermark,
  markOrigin,
  spots,
  toUserSpace,
  unsupportedCharacters,
  watermarkFont,
  watermarkMarks,
} from "./logic";

const a4 = { width: 595, height: 842 };
const text = { width: 7, height: 0.7 };

describe("cleanText", () => {
  it("keeps one line with single spaces", () => {
    expect(cleanText("  NO\n VÁLIDO \t ")).toBe("NO VÁLIDO");
  });
});

describe("unsupportedCharacters", () => {
  it("accepts Spanish and Portuguese letters and lists what the font cannot write", async () => {
    const font = await watermarkFont();
    expect(unsupportedCharacters(font, "CONFIDENCIAL Ñandú çã € «copia»")).toEqual([]);
    expect(unsupportedCharacters(font, "Listo ✓ ✓ 漢")).toEqual(["✓", "漢"]);
  });
});

describe("fitWatermark", () => {
  it("grows with the size and runs as long as the page allows", () => {
    expect(fitWatermark(a4, text, 0, 0.5)).toBeCloseTo((595 * 0.5) / 7);
    expect(fitWatermark(a4, text, 45, 0.6)).toBeCloseTo(fitWatermark(a4, text, 45, 0.3) * 2);
  });

  it("keeps the turned text inside the page at full size", () => {
    const fontSize = fitWatermark(a4, text, 45, 1);
    expect((text.width + text.height) * fontSize * Math.SQRT1_2).toBeCloseTo(595);
  });

  it("never makes a short text taller than a third of the page", () => {
    expect(fitWatermark(a4, { width: 1.4, height: 0.7 }, 0, 1)).toBeCloseTo((595 * 0.3) / 0.7);
  });
});

describe("watermarkMarks", () => {
  const page = { width: 600, height: 800 };
  const layout = { size: 0.3, angle: 0, mosaic: false };

  it("puts one mark in each of the nine spots, inside the margins", () => {
    const origins = spots.map((spot) => watermarkMarks(page, text, { ...layout, spot }).origins);
    expect(origins.every((marks) => marks.length === 1)).toBe(true);
    const [topLeft, , , , center, , , , bottomRight] = origins.map((marks) => marks[0]);
    expect(topLeft.x).toBeCloseTo(30);
    expect(topLeft.y).toBeCloseTo(752);
    expect(center.x).toBeCloseTo(210);
    expect(center.y).toBeCloseTo(391);
    expect(bottomRight.x).toBeCloseTo(390);
    expect(bottomRight.y).toBeCloseTo(30);
  });

  it("centers a mark that is too wide for its side", () => {
    const [mark] = watermarkMarks(page, text, { ...layout, size: 1, spot: "left" }).origins;
    expect(mark.x).toBeCloseTo(0);
  });

  it("tiles the mosaic over the whole page with a smaller text", () => {
    const single = watermarkMarks(page, text, { size: 0.6, angle: 45, spot: "center", mosaic: false });
    const mosaic = watermarkMarks(page, text, { size: 0.6, angle: 45, spot: "center", mosaic: true });
    expect(mosaic.fontSize).toBeLessThan(single.fontSize);
    expect(mosaic.origins.length).toBeGreaterThan(10);
    const quarters = new Set(mosaic.origins.map(({ x, y }) => `${x < 300}${y < 400}`));
    expect(quarters.size).toBe(4);
  });
});

describe("markOrigin", () => {
  it("starts the text so that its middle lands on the point, at any angle", () => {
    for (const angle of [0, 30, 45, 90, 180, -60]) {
      const origin = markOrigin({ x: 310, y: 420 }, angle, 300, 40);
      const radians = (angle * Math.PI) / 180;
      expect(origin.x + Math.cos(radians) * 150 - Math.sin(radians) * 20).toBeCloseTo(310);
      expect(origin.y + Math.sin(radians) * 150 + Math.cos(radians) * 20).toBeCloseTo(420);
    }
  });
});

describe("toUserSpace", () => {
  it("maps a point of the page as seen to the page's own coordinates", () => {
    const box = { x: 10, y: 20, width: 600, height: 800 };
    expect(toUserSpace(box, 0, { x: 5, y: 7 })).toEqual({ x: 15, y: 27 });
    expect(toUserSpace(box, 90, { x: 5, y: 7 })).toEqual({ x: 603, y: 25 });
    expect(toUserSpace(box, 180, { x: 5, y: 7 })).toEqual({ x: 605, y: 813 });
    expect(toUserSpace(box, 270, { x: 5, y: 7 })).toEqual({ x: 17, y: 815 });
  });
});

type Line = { text: string; bbox: number[]; direction: number[] };

function linesOf(output: Uint8Array) {
  const document = mupdf.Document.openDocument(output, "application/pdf");
  return Array.from({ length: document.countPages() }, (_, index) => {
    const page = document.loadPage(index);
    const lines: Line[] = [];
    page.toStructuredText("").walk({
      beginLine: (bbox, _mode, direction) => lines.push({ text: "", bbox, direction }),
      onChar: (character) => {
        const line = lines.at(-1);
        if (line) line.text += character;
      },
    });
    return { bounds: page.getBounds(), lines };
  });
}

async function samplePdf() {
  const source = await PDFDocument.create();
  const font = await source.embedFont(StandardFonts.Helvetica);
  source.addPage([595, 842]).drawText("Contenido", { x: 50, y: 780, size: 12, font });
  source.addPage([842, 595]);
  source.addPage([595, 842]).setRotation(degrees(90));
  return source.save();
}

const base = { text: "CONFIDENCIAL", size: 0.6, opacity: 0.3, angle: 45, spot: "center" as const, mosaic: false };

describe("addWatermark", () => {
  it("writes the text in the middle of every page, at the chosen angle as seen", async () => {
    const pages = linesOf(await addWatermark(await samplePdf(), { ...base, pages: [0, 1, 2] }));
    expect(pages).toHaveLength(3);
    for (const { bounds, lines } of pages) {
      const [left, top, right, bottom] = bounds;
      const mark = lines.find((line) => line.text === "CONFIDENCIAL");
      expect(mark).toBeDefined();
      if (!mark) continue;
      expect(Math.atan2(-mark.direction[1], mark.direction[0])).toBeCloseTo(Math.PI / 4, 2);
      expect((mark.bbox[0] + mark.bbox[2]) / 2).toBeCloseTo((left + right) / 2, -1);
      expect((mark.bbox[1] + mark.bbox[3]) / 2).toBeCloseTo((top + bottom) / 2, -1);
    }
  });

  it("marks only the chosen pages and keeps their content", async () => {
    const pages = linesOf(await addWatermark(await samplePdf(), { ...base, pages: [1] }));
    const marked = pages.map(({ lines }) => lines.some((line) => line.text.includes("CONFIDENCIAL")));
    expect(marked).toEqual([false, true, false]);
    expect(pages[0].lines.some((line) => line.text === "Contenido")).toBe(true);
  });

  it("repeats the text across the page in a mosaic", async () => {
    const [first] = linesOf(await addWatermark(await samplePdf(), { ...base, mosaic: true, pages: [0] }));
    const count = first.lines.map((line) => line.text).join(" ").split("CONFIDENCIAL").length - 1;
    expect(count).toBeGreaterThan(10);
  });
});
