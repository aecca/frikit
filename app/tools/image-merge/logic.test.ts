import { describe, expect, it } from "vitest";
import { maxCanvasPixels } from "~/lib/canvas-size";
import { autoColumns, computeMergeLayout, defaultFormat, fillFor, hasTransparency, type MergeOptions, planMerge } from "./logic";

const base: MergeOptions = { layout: "horizontal", gap: 0, padding: 0, matchSide: true, columns: 2 };

describe("image-merge layout", () => {
  it("merges horizontally with height alignment, gap, and padding", () => {
    const result = computeMergeLayout(
      [
        { width: 400, height: 200 },
        { width: 300, height: 400 },
      ],
      { ...base, gap: 20, padding: 10 },
    );
    expect(result.width).toBe(1140);
    expect(result.height).toBe(420);
    expect(result.placements[0]).toEqual({ x: 10, y: 10, width: 800, height: 400 });
    expect(result.placements[1]).toEqual({ x: 830, y: 10, width: 300, height: 400 });
  });

  it("merges vertically with width alignment", () => {
    const result = computeMergeLayout(
      [
        { width: 500, height: 300 },
        { width: 1000, height: 400 },
      ],
      { ...base, layout: "vertical", gap: 16 },
    );
    expect(result.width).toBe(1000);
    expect(result.height).toBe(1016);
    expect(result.placements[1]).toEqual({ x: 0, y: 616, width: 1000, height: 400 });
  });

  it("lays out a grid with the chosen number of columns", () => {
    const nine = Array.from({ length: 9 }, () => ({ width: 800, height: 600 }));
    const grid = computeMergeLayout(nine, { ...base, layout: "grid", columns: 3, gap: 16, padding: 16 });
    expect(grid.width).toBe(3 * 800 + 2 * 16 + 32);
    expect(grid.height).toBe(3 * 600 + 2 * 16 + 32);
    expect(grid.placements[4]).toEqual({ x: 16 + 816, y: 16 + 616, width: 800, height: 600 });
    const wide = computeMergeLayout(nine, { ...base, layout: "grid", columns: 5 });
    expect(wide.width).toBe(4000);
    expect(wide.height).toBe(1200);
    const tooMany = computeMergeLayout(nine.slice(0, 2), { ...base, layout: "grid", columns: 6 });
    expect(tooMany.width).toBe(1600);
  });

  it("picks a square-ish number of columns by default", () => {
    expect([1, 2, 3, 4, 5, 9, 10].map(autoColumns)).toEqual([1, 2, 2, 2, 3, 3, 4]);
  });
});

describe("image-merge size limit", () => {
  it("keeps five phone screenshots stacked at full resolution", () => {
    const shots = Array.from({ length: 5 }, () => ({ width: 1170, height: 2532 }));
    const plan = planMerge(shots, { ...base, layout: "vertical", gap: 16, padding: 16 });
    expect(plan.reduced).toBe(false);
    expect(plan.width).toBe(1202);
    expect(plan.height).toBe(5 * 2532 + 4 * 16 + 32);
    expect(plan.placements[4].width).toBe(1170);
  });

  it("scales down by area only when the full result is too big, and says so", () => {
    const photos = Array.from({ length: 4 }, () => ({ width: 4032, height: 3024 }));
    const plan = planMerge(photos, base);
    expect(plan.reduced).toBe(true);
    expect(plan.full).toEqual({ width: 16128, height: 3024 });
    expect(plan.width * plan.height).toBeLessThanOrEqual(maxCanvasPixels);
    expect(plan.width / plan.height).toBeCloseTo(16128 / 3024, 2);
    expect(plan.placements[3].x + plan.placements[3].width).toBeLessThanOrEqual(plan.width);
  });
});

describe("image-merge output format", () => {
  it("uses JPEG for photos and PNG when there is transparency", () => {
    expect(defaultFormat(false, "white")).toBe("jpeg");
    expect(defaultFormat(true, "white")).toBe("png");
    expect(defaultFormat(false, "transparent")).toBe("png");
  });

  it("detects transparent pixels", () => {
    expect(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]))).toBe(false);
    expect(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 0]))).toBe(true);
  });

  it("fills the background only when the format needs it", () => {
    expect(fillFor("transparent", "png")).toBeNull();
    expect(fillFor("transparent", "jpeg")).toBe("#ffffff");
    expect(fillFor("black", "png")).toBe("#111111");
  });
});
