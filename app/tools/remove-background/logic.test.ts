import { describe, expect, it } from "vitest";
import { brushSizes, brushSpacing, exportFormat, outputName, resizeBrush, stampsBetween, strokeStamps } from "./logic";

describe("format", () => {
  it("keeps transparency in PNG whatever was chosen", () => {
    expect(exportFormat("transparent", "jpeg")).toBe("png");
    expect(exportFormat("white", "jpeg")).toBe("jpeg");
    expect(exportFormat("color", "png")).toBe("png");
  });
});

describe("outputName", () => {
  it("names the cutout in each language with the right extension", () => {
    expect(outputName("producto.jpeg", "png", "sin-fondo")).toBe("producto-sin-fondo.png");
    expect(outputName("produto.png", "jpeg", "sem-fundo")).toBe("produto-sem-fundo.jpg");
    expect(outputName("shoe.webp", "jpeg", "no-background")).toBe("shoe-no-background.jpg");
    expect(outputName("sin extension", "png", "sin-fondo")).toBe("sin extension-sin-fondo.png");
  });
});

describe("touch-up brush", () => {
  it("leaves no gaps between stamps along a fast stroke", () => {
    const stamps = stampsBetween({ x: 0, y: 0 }, { x: 30, y: 40 }, 10);
    expect(stamps).toHaveLength(5);
    expect(stamps.at(-1)).toEqual({ x: 30, y: 40 });
    expect(stamps[0]).toEqual({ x: 6, y: 8 });
  });

  it("stamps once when the pointer barely moves", () => {
    expect(stampsBetween({ x: 5, y: 5 }, { x: 5, y: 5 }, 10)).toEqual([{ x: 5, y: 5 }]);
  });

  it("replays a stroke from its first spot with spacing that follows the size", () => {
    expect(brushSpacing(40)).toBe(6);
    expect(brushSpacing(2)).toBe(1);
    const stamps = strokeStamps({ brush: "erase", size: 40, spots: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 6 }] });
    expect(stamps).toEqual([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 6 }]);
    expect(strokeStamps({ brush: "restore", size: 10, spots: [] })).toEqual([]);
  });

  it("grows and shrinks the brush in steps within its limits", () => {
    expect(resizeBrush(40, 1)).toBe(50);
    expect(resizeBrush(40, -1)).toBe(32);
    expect(resizeBrush(brushSizes.max, 1)).toBe(brushSizes.max);
    expect(resizeBrush(brushSizes.min, -1)).toBe(brushSizes.min);
  });
});
