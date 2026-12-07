import { describe, expect, it } from "vitest";
import { fitCanvas, maxCanvasPixels, maxCanvasSide } from "./canvas-size";

describe("fitCanvas", () => {
  it("keeps the full size when the area fits", () => {
    expect(fitCanvas(1202, 12756)).toEqual({ width: 1202, height: 12756, scale: 1, reduced: false });
  });

  it("limits by area and keeps the aspect ratio", () => {
    const fit = fitCanvas(12000, 4000);
    expect(fit.reduced).toBe(true);
    expect(fit.width * fit.height).toBeLessThanOrEqual(maxCanvasPixels);
    expect(fit.width / fit.height).toBeCloseTo(3, 2);
    expect(fit.width).toBeGreaterThan(7000);
  });

  it("limits a very long side even when the area is small", () => {
    const fit = fitCanvas(400, 40000);
    expect(fit.height).toBeLessThanOrEqual(maxCanvasSide);
    expect(fit.width / fit.height).toBeCloseTo(0.01, 3);
  });
});
