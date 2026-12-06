import * as mupdf from "mupdf";
import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { addWatermark, cleanText, fitWatermark, placeText, unsupportedCharacters, watermarkFont, watermarkName } from "./logic";

describe("watermarkName", () => {
  it("adds a suffix in each language", () => {
    expect(watermarkName("Propuesta.pdf", "es")).toBe("Propuesta-marca-de-agua.pdf");
    expect(watermarkName("proposta.pdf", "pt")).toBe("proposta-marca-dagua.pdf");
    expect(watermarkName("proposal.pdf", "en")).toBe("proposal-watermarked.pdf");
  });
});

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
  const a4 = { width: 595, height: 842 };
  const text = { width: 7, height: 0.7 };

  it("runs along the diagonal and grows with the size", () => {
    const small = fitWatermark(a4, text, "diagonal", 0.3);
    const large = fitWatermark(a4, text, "diagonal", 0.6);
    expect(small.angle).toBeCloseTo(54.75, 1);
    expect(large.fontSize).toBeCloseTo(small.fontSize * 2);
    expect(fitWatermark(a4, text, "horizontal", 0.5)).toEqual({ angle: 0, fontSize: (595 * 0.5) / 7 });
  });

  it("never makes a short text taller than a third of the page", () => {
    expect(fitWatermark(a4, { width: 1.4, height: 0.7 }, "horizontal", 1).fontSize).toBeCloseTo((595 * 0.3) / 0.7);
  });
});

describe("placeText", () => {
  it("centers the text on the page for every rotation", () => {
    const box = { x: 10, y: 20, width: 600, height: 800 };
    for (const [turn, angle] of [[0, 0], [0, 45], [90, 30], [180, 0], [270, 60]]) {
      const spot = placeText(box, turn, angle, 300, 40);
      const radians = (spot.rotation * Math.PI) / 180;
      expect(spot.rotation).toBe(angle + turn);
      expect(spot.x + Math.cos(radians) * 150 - Math.sin(radians) * 20).toBeCloseTo(310);
      expect(spot.y + Math.sin(radians) * 150 + Math.cos(radians) * 20).toBeCloseTo(420);
    }
  });
});

describe("addWatermark", () => {
  it("writes the text across every page, upright and diagonal as seen", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    source.addPage([595, 842]).drawText("Contenido", { x: 50, y: 780, size: 12, font });
    source.addPage([842, 595]);
    source.addPage([595, 842]).setRotation(degrees(90));
    const output = await addWatermark(await source.save(), { text: "CONFIDENCIAL", layout: "diagonal", size: 0.6, opacity: 0.3 });
    const document = mupdf.Document.openDocument(output, "application/pdf");
    expect(document.countPages()).toBe(3);
    for (let index = 0; index < 3; index += 1) {
      const page = document.loadPage(index);
      const [left, top, right, bottom] = page.getBounds();
      const lines: { text: string; bbox: number[]; direction: number[] }[] = [];
      page.toStructuredText("").walk({
        beginLine: (bbox, _mode, direction) => lines.push({ text: "", bbox, direction }),
        onChar: (character) => {
          const line = lines.at(-1);
          if (line) line.text += character;
        },
      });
      const mark = lines.find((line) => line.text === "CONFIDENCIAL");
      expect(mark).toBeDefined();
      if (!mark) continue;
      const expected = Math.atan2(bottom - top, right - left);
      expect(Math.atan2(-mark.direction[1], mark.direction[0])).toBeCloseTo(expected, 2);
      expect((mark.bbox[0] + mark.bbox[2]) / 2).toBeCloseTo((left + right) / 2, -1);
      expect((mark.bbox[1] + mark.bbox[3]) / 2).toBeCloseTo((top + bottom) / 2, -1);
    }
  });
});
