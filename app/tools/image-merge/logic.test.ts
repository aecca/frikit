import { describe, expect, it } from "vitest";
import { computeMergeLayout, maxOutputSide } from "./logic";

describe("image-merge logic", () => {
  it("merges horizontally with height alignment, gap, and padding", () => {
    const result = computeMergeLayout(
      [
        { width: 400, height: 200 },
        { width: 300, height: 400 },
      ],
      "horizontal",
      20,
      10,
      true,
    );
    // First scales 400x200 -> 800x400 to match height 400; total inner width = 800 + 20 + 300 = 1120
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
      "vertical",
      16,
      0,
      true,
    );
    // First scales 500x300 -> 1000x600; total height = 600 + 16 + 400 = 1016
    expect(result.width).toBe(1000);
    expect(result.height).toBe(1016);
    expect(result.placements[1]).toEqual({ x: 0, y: 616, width: 1000, height: 400 });
  });

  it("lays out 3 images in a 2-column grid and caps giant outputs", () => {
    const grid = computeMergeLayout(
      [
        { width: 3000, height: 2000 },
        { width: 3000, height: 2000 },
        { width: 3000, height: 2000 },
      ],
      "grid",
      0,
      0,
      true,
    );
    expect(Math.max(grid.width, grid.height)).toBeLessThanOrEqual(maxOutputSide);
    expect(grid.placements).toHaveLength(3);
  });
});
