import * as mupdf from "mupdf";
import { degrees, PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { fitPlacement, freePlacement, heightRatio, placeAt, resizePlacement, signPdf, startPlacement, toUserSpace } from "./logic";

const a4 = { width: 595, height: 842 };
const wide = { width: 300, height: 100 };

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

  it("centers a dropped signature on the point, inside the page", () => {
    const dropped = placeAt({ x: 0.5, y: 0.5 }, 0.3, wide, a4);
    expect(dropped.x).toBeCloseTo(0.35);
    expect(dropped.y + (dropped.width * heightRatio(wide, a4)) / 2).toBeCloseTo(0.5);
    expect(placeAt({ x: 0.99, y: 0.01 }, 0.3, wide, a4)).toMatchObject({ x: 0.7, y: 0 });
  });

  it("puts another signature on the same page above the ones already there", () => {
    const first = freePlacement([], wide, a4);
    expect(first).toEqual(startPlacement(wide, a4));
    const second = freePlacement([first], wide, a4);
    const height = first.width * heightRatio(wide, a4);
    expect(second.x).toBeCloseTo(first.x);
    expect(second.y + height).toBeLessThan(first.y);
    expect(freePlacement([{ x: 0, y: 0, width: 0.2 }], wide, a4)).toEqual(first);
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
  const found: number[][] = [];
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
      found.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    },
  });
  page.run(device, mupdf.Matrix.identity);
  device.close();
  return { found, page: { left, top, width: right - left, height: bottom - top }, pages: document.countPages() };
}

async function threePages() {
  const source = await PDFDocument.create();
  source.addPage([595, 842]);
  source.addPage([595, 842]).setRotation(degrees(90));
  source.addPage([842, 595]).setRotation(degrees(270));
  return source.save();
}

describe("signPdf", () => {
  it("puts each signature where it was placed on its page as seen, upright", async () => {
    const spot = { x: 0.5, y: 0.25, width: 0.3 };
    const signed = await signPdf(await threePages(), [0, 1, 2].map((page) => ({ page, spot })), signaturePng());
    for (const index of [0, 1, 2]) {
      const { found, page, pages } = imageBounds(signed, index);
      expect(pages).toBe(3);
      expect(found).toHaveLength(1);
      const [x0, y0, x1, y1] = found[0];
      expect((x0 - page.left) / page.width).toBeCloseTo(0.5, 3);
      expect((y0 - page.top) / page.height).toBeCloseTo(0.25, 3);
      expect((x1 - x0) / page.width).toBeCloseTo(0.3, 3);
      expect((x1 - x0) / (y1 - y0)).toBeCloseTo(3, 3);
    }
  });

  it("signs several times on one page and leaves the other pages alone", async () => {
    const signed = await signPdf(
      await threePages(),
      [
        { page: 2, spot: { x: 0.1, y: 0.1, width: 0.2 } },
        { page: 2, spot: { x: 0.6, y: 0.7, width: 0.3 } },
        { page: 7, spot: { x: 0.1, y: 0.1, width: 0.2 } },
      ],
      signaturePng(),
    );
    expect(imageBounds(signed, 0).found).toHaveLength(0);
    expect(imageBounds(signed, 1).found).toHaveLength(0);
    expect(imageBounds(signed, 2).found).toHaveLength(2);
  });
});
