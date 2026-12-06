import { degrees, PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { addPageNumbers, numbering, numberMargin, placeNumber } from "./logic";

type PageSpec = { angle?: number; crop?: [number, number, number, number] };

async function pdfWith(pages: PageSpec[]) {
  const document = await PDFDocument.create();
  for (const spec of pages) {
    const page = document.addPage([600, 800]);
    if (spec.angle) page.setRotation(degrees(spec.angle));
    if (spec.crop) page.setCropBox(...spec.crop);
  }
  return document.save();
}

async function shownLabels(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, verbosity: 0 });
  const pdf = await task.promise;
  const labels = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const [a, b, , , e, f]: number[] = item.transform;
      const scale = Math.hypot(a, b);
      const [startX, startY] = viewport.convertToViewportPoint(e, f);
      const [endX, endY] = viewport.convertToViewportPoint(e + (a / scale) * item.width, f + (b / scale) * item.width);
      labels.push({ page: number, text: item.str, startX, startY, endX, endY, width: viewport.width, height: viewport.height });
    }
  }
  await task.destroy();
  return labels;
}

const ofTotal = (number: number, total: number) => `${number} de ${total}`;

describe("numbering", () => {
  it("numbers every page from the start number, and the total is the last number", () => {
    expect(numbering(12, 1, false)).toEqual({ first: 0, count: 12, last: 12 });
    expect(numbering(12, 3, false)).toEqual({ first: 0, count: 12, last: 14 });
  });

  it("leaves the cover out: the next page gets the start number and the total counts what is numbered", () => {
    expect(numbering(12, 1, true)).toEqual({ first: 1, count: 11, last: 11 });
    expect(numbering(12, 5, true)).toEqual({ first: 1, count: 11, last: 15 });
    expect(numbering(1, 1, true)).toEqual({ first: 1, count: 0, last: 0 });
  });
});

describe("number placement", () => {
  it("keeps half an inch from the edge, less on tiny pages", () => {
    expect(numberMargin({ width: 595.28, height: 841.89 })).toBe(36);
    expect(numberMargin({ width: 200, height: 100 })).toBe(10);
  });

  it("maps the spot to page space for each rotation", () => {
    const box = { x: 40, y: 50, width: 500, height: 700 };
    const label = { width: 20, height: 7 };
    expect(placeNumber(box, 0, label, "bottom", "center")).toEqual({ x: 280, y: 86, rotation: 0 });
    expect(placeNumber(box, 90, label, "bottom", "center")).toEqual({ x: 504, y: 390, rotation: 90 });
    expect(placeNumber(box, 180, label, "bottom", "center")).toEqual({ x: 300, y: 714, rotation: 180 });
    expect(placeNumber(box, 270, label, "bottom", "center")).toEqual({ x: 76, y: 410, rotation: 270 });
  });
});

describe("addPageNumbers", () => {
  it("writes the expected numbers when the cover is skipped and the start changes", async () => {
    const source = await pdfWith([{}, {}, {}]);
    const numbered = await addPageNumbers(source, { place: "bottom", align: "center", start: 5, skipFirst: true, label: ofTotal });
    expect((await shownLabels(numbered)).map(({ page, text }) => ({ page, text }))).toEqual([
      { page: 2, text: "5 de 6" },
      { page: 3, text: "6 de 6" },
    ]);
  });

  it("puts the number upright at the bottom center of every rotated or cropped page", async () => {
    const crop: [number, number, number, number] = [40, 50, 500, 700];
    const source = await pdfWith([{ crop }, { angle: 90, crop }, { angle: 180, crop }, { angle: 270, crop }, {}]);
    const numbered = await addPageNumbers(source, { place: "bottom", align: "center", start: 1, skipFirst: false, label: ofTotal });
    const labels = await shownLabels(numbered);
    expect(labels.map((label) => [label.width, label.height])).toEqual([
      [500, 700],
      [700, 500],
      [500, 700],
      [700, 500],
      [600, 800],
    ]);
    for (const label of labels) {
      expect(label.endX).toBeGreaterThan(label.startX);
      expect(label.endY).toBeCloseTo(label.startY, 3);
      expect(label.startY).toBeCloseTo(label.height - 36, 3);
      expect((label.startX + label.endX) / 2).toBeCloseTo(label.width / 2, 3);
    }
  });

  it("puts the number at the top right, under the edge, on rotated pages too", async () => {
    const source = await pdfWith([{}, { angle: 90 }, { angle: 270, crop: [40, 50, 500, 700] }]);
    const numbered = await addPageNumbers(source, { place: "top", align: "right", start: 1, skipFirst: false, label: ofTotal });
    const labels = await shownLabels(numbered);
    expect(labels.map((label) => label.text)).toEqual(["1 de 3", "2 de 3", "3 de 3"]);
    for (const label of labels) {
      expect(label.endY).toBeCloseTo(label.startY, 3);
      expect(label.startY).toBeCloseTo(36 + 7.18, 3);
      expect(label.endX).toBeCloseTo(label.width - 36, 3);
    }
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(
      addPageNumbers(new TextEncoder().encode("hola"), { place: "bottom", align: "center", start: 1, skipFirst: false, label: ofTotal }),
    ).rejects.toThrow();
  });
});
