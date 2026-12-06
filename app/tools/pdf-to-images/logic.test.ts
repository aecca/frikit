import { describe, expect, it } from "vitest";
import { imageName, imageSize, qualityDpi, renderScale, zipName } from "./logic";

const a4 = { width: 595.28, height: 841.89 };

describe("renderScale", () => {
  it("turns dots per inch into a scale over the PDF's 72 points per inch", () => {
    expect(renderScale(a4.width, a4.height, qualityDpi.normal)).toBeCloseTo(150 / 72);
    expect(renderScale(a4.width, a4.height, qualityDpi.high)).toBeCloseTo(300 / 72);
    expect(Math.round(a4.width * renderScale(a4.width, a4.height, 300))).toBe(2480);
    expect(Math.round(a4.height * renderScale(a4.width, a4.height, 300))).toBe(3508);
  });

  it("lowers the scale so a huge page still fits in a canvas", () => {
    const poster = { width: 2384, height: 3370 };
    const scale = renderScale(poster.width, poster.height, 300);
    expect(scale).toBeLessThan(300 / 72);
    expect(poster.width * scale * poster.height * scale).toBeLessThanOrEqual(16_777_216 * 1.0001);
  });

  it("keeps the longest side of a long strip within the canvas limit", () => {
    const receipt = { width: 200, height: 14_400 };
    expect(receipt.height * renderScale(receipt.width, receipt.height, 300)).toBeLessThanOrEqual(16_384);
  });
});

describe("imageSize", () => {
  it("gives the pixel size of the image the page turns into", () => {
    expect(imageSize(a4, "normal")).toEqual({ width: 1241, height: 1754 });
    expect(imageSize(a4, "high")).toEqual({ width: 2481, height: 3508 });
  });

  it("follows the canvas limit on huge pages", () => {
    const { width, height } = imageSize({ width: 2384, height: 3370 }, "high");
    expect(width * height).toBeLessThanOrEqual(16_777_216 * 1.001);
  });
});

describe("names", () => {
  it("numbers each page after the file", () => {
    expect(imageName("contrato.pdf", 3, 12, "jpeg")).toBe("contrato-3.jpg");
    expect(imageName("informe.final.pdf", 1, 2, "png")).toBe("informe.final-1.png");
    expect(zipName("contrato.pdf")).toBe("contrato.zip");
  });

  it("drops the number when the PDF has one page", () => {
    expect(imageName("recibo.pdf", 1, 1, "jpeg")).toBe("recibo.jpg");
  });
});
