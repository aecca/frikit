import { describe, expect, it } from "vitest";
import { mimeForFormat, normalizeBox, pixelateImageData, redactedFileName } from "./logic";

describe("photo-blur logic", () => {
  it("normalizes and clamps dragged coordinates in any direction", () => {
    expect(normalizeBox(0.8, 0.7, 0.2, 0.1)).toEqual({
      x: 0.2,
      y: 0.1,
      width: 0.6000000000000001,
      height: 0.6,
    });
    expect(normalizeBox(-0.5, 0.2, 1.4, 1.2)).toEqual({
      x: 0,
      y: 0.2,
      width: 1,
      height: 0.8,
    });
  });

  it("averages RGB channels across each mosaic block deterministically", () => {
    // 2x2 image: top-left red (200,0,0), top-right green (0,200,0), bottom-left blue (0,0,200), bottom-right white (200,200,200)
    const data = new Uint8ClampedArray([
      200, 0, 0, 255,
      0, 200, 0, 255,
      0, 0, 200, 255,
      200, 200, 200, 255,
    ]);
    pixelateImageData(data, 2, 2, 2);
    // Average across 4 pixels is (100, 100, 100, 255) for every pixel
    for (let i = 0; i < 4; i += 1) {
      expect(Array.from(data.slice(i * 4, i * 4 + 4))).toEqual([100, 100, 100, 255]);
    }
  });

  it("builds output file names and MIME types cleanly", () => {
    expect(redactedFileName("documento.HEIC", "jpeg", "difuminada")).toBe("documento-difuminada.jpg");
    expect(redactedFileName("captura.png", "webp", "blurred")).toBe("captura-blurred.webp");
    expect(mimeForFormat("jpeg")).toBe("image/jpeg");
    expect(mimeForFormat("png")).toBe("image/png");
    expect(mimeForFormat("webp")).toBe("image/webp");
  });
});
