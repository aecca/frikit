import * as mupdf from "mupdf";
import { degrees, PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  fitPlacement,
  heightRatio,
  inkFromPhoto,
  resizePlacement,
  signedName,
  signPdf,
  smoothPath,
  startPlacement,
  toUserSpace,
} from "./logic";

const a4 = { width: 595, height: 842 };
const wide = { width: 300, height: 100 };

describe("signedName", () => {
  it("adds a suffix in each language", () => {
    expect(signedName("Contrato.pdf", "es")).toBe("Contrato-firmado.pdf");
    expect(signedName("contrato.pdf", "pt")).toBe("contrato-assinado.pdf");
    expect(signedName("lease.pdf", "en")).toBe("lease-signed.pdf");
  });
});

describe("placement", () => {
  it("starts at the lower right, a third of the page wide", () => {
    const placement = startPlacement(wide, a4);
    expect(placement.width).toBeCloseTo(0.3);
    expect(placement.x).toBeCloseTo(0.62);
    expect(placement.y + placement.width * heightRatio(wide, a4)).toBeCloseTo(0.9);
  });

  it("keeps the signature inside the page and its size within limits", () => {
    expect(fitPlacement({ x: 0.9, y: -0.2, width: 0.3 }, wide, a4)).toMatchObject({ x: 0.7, y: 0, width: 0.3 });
    expect(fitPlacement({ x: 0, y: 0, width: 0.01 }, wide, a4).width).toBeCloseTo(0.08);
    expect(fitPlacement({ x: 0, y: 0, width: 3 }, wide, a4).width).toBe(1);
    const tall = { width: 100, height: 900 };
    const fitted = fitPlacement({ x: 0, y: 0.5, width: 0.9 }, tall, a4);
    expect(fitted.width * heightRatio(tall, a4)).toBeCloseTo(1);
    expect(fitted.y).toBeCloseTo(0);
  });

  it("resizes from the same corner", () => {
    expect(resizePlacement({ x: 0.1, y: 0.2, width: 0.3 }, 0.4, wide, a4)).toMatchObject({ x: 0.1, y: 0.2, width: 0.4 });
  });
});

describe("toUserSpace", () => {
  const box = { x: 10, y: 20, width: 600, height: 800 };

  it("maps a point of the page as seen to the page's own coordinates", () => {
    expect(toUserSpace(box, 0, { x: 5, y: 7 })).toEqual({ x: 15, y: 27 });
    expect(toUserSpace(box, 90, { x: 5, y: 7 })).toEqual({ x: 603, y: 25 });
    expect(toUserSpace(box, 180, { x: 5, y: 7 })).toEqual({ x: 605, y: 813 });
    expect(toUserSpace(box, 270, { x: 5, y: 7 })).toEqual({ x: 17, y: 815 });
  });
});

function signaturePng() {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 300, 100], true);
  pixmap.clear(0);
  return pixmap.asPNG();
}

function imageBounds(data: Uint8Array, index: number) {
  const document = mupdf.Document.openDocument(data, "application/pdf");
  const page = document.loadPage(index);
  const [left, top, right, bottom] = page.getBounds();
  let found: number[] | undefined;
  const device = new mupdf.Device({
    fillImage(_image, ctm) {
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([u, v]) => [ctm[0] * u + ctm[2] * v + ctm[4], ctm[1] * u + ctm[3] * v + ctm[5]]);
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      found = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    },
  });
  page.run(device, mupdf.Matrix.identity);
  device.close();
  return { found, page: { left, top, width: right - left, height: bottom - top }, pages: document.countPages() };
}

describe("signPdf", () => {
  it("puts the signature where it was placed on the page as seen, upright", async () => {
    const source = await PDFDocument.create();
    source.addPage([595, 842]);
    source.addPage([595, 842]).setRotation(degrees(90));
    source.addPage([842, 595]).setRotation(degrees(270));
    const bytes = await source.save();
    const placement = { x: 0.5, y: 0.25, width: 0.3 };
    for (const index of [0, 1, 2]) {
      const signed = await signPdf(bytes, index, placement, signaturePng());
      const { found, page, pages } = imageBounds(signed, index);
      expect(pages).toBe(3);
      expect(found).toBeDefined();
      if (!found) continue;
      const [x0, y0, x1, y1] = found;
      expect((x0 - page.left) / page.width).toBeCloseTo(0.5, 3);
      expect((y0 - page.top) / page.height).toBeCloseTo(0.25, 3);
      expect((x1 - x0) / page.width).toBeCloseTo(0.3, 3);
      expect((x1 - x0) / (y1 - y0)).toBeCloseTo(3, 3);
    }
  });
});

function photo(width: number, height: number, paint: (x: number, y: number) => [number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      pixels.set([...paint(x, y), 255], at);
    }
  }
  return pixels;
}

describe("inkFromPhoto", () => {
  it("keeps only the ink, in its color, and crops away the paper and the desk", () => {
    const width = 400;
    const height = 200;
    const pixels = photo(width, height, (x, y) => {
      if (x < 20) return [30, 25, 20];
      const onStroke = Math.abs(y - (100 + 40 * Math.sin(x / 25))) < 3 && x > 100 && x < 300;
      if (onStroke) return [20, 40, 120];
      const paper = 215 + Math.round((x / width) * 30) + ((x * 31 + y * 17) % 7) - 3;
      return [paper, paper, paper - 5];
    });
    const ink = inkFromPhoto(pixels, width, height);
    expect(ink).not.toBeNull();
    if (!ink) return;
    expect(ink.width).toBeGreaterThan(195);
    expect(ink.width).toBeLessThan(215);
    expect(ink.height).toBeGreaterThan(80);
    expect(ink.height).toBeLessThan(100);
    expect([...ink.pixels.slice(0, 3)]).toEqual([20, 40, 120]);
    expect(ink.pixels[3]).toBe(0);
    const opaque = Array.from({ length: ink.width * ink.height }, (_, index) => ink.pixels[index * 4 + 3]).filter((alpha) => alpha === 255);
    expect(opaque.length).toBeGreaterThan(1000);
  });

  it("finds nothing on a blank or busy photo", () => {
    expect(inkFromPhoto(photo(50, 50, () => [240, 240, 240]), 50, 50)).toBeNull();
    expect(inkFromPhoto(photo(50, 50, (x) => (x % 2 ? [200, 200, 200] : [190, 190, 190])), 50, 50)).toBeNull();
    expect(inkFromPhoto(photo(60, 60, (x, y) => ((x + y) % 4 < 2 ? [10, 10, 10] : [250, 250, 250])), 60, 60)).toBeNull();
  });
});

describe("smoothPath", () => {
  it("draws a dot, a line and curves through the midpoints", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 1, y: 2 }])).toBe("M1 2L1.01 2");
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBe("M0 0L10 0");
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }])).toBe("M0 0Q10 10 15 5L20 0");
  });
});
