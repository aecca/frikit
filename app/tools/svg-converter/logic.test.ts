import { describe, expect, it } from "vitest";
import { maxCanvasPixels } from "~/lib/canvas-size";
import {
  decimalsFor,
  exportSize,
  parseLength,
  parseViewBox,
  roundLength,
  roundNumberList,
  roundPathData,
  shortNumber,
  svgSize,
  transformScale,
  withNamespaces,
} from "./logic";

const root = (width: string | null, height: string | null, viewBox: string | null, fontSize: string | null = null) => ({ width, height, viewBox, fontSize });

describe("svg size", () => {
  it("reads lengths in every absolute unit", () => {
    expect(parseLength("120")).toBe(120);
    expect(parseLength("120px")).toBe(120);
    expect(parseLength("1in")).toBe(96);
    expect(parseLength("2.54cm")).toBeCloseTo(96, 10);
    expect(parseLength("25.4mm")).toBeCloseTo(96, 10);
    expect(parseLength("72pt")).toBeCloseTo(96, 10);
    expect(parseLength("1pc")).toBe(16);
    expect(parseLength("2em")).toBe(32);
    expect(parseLength("2em", 10)).toBe(20);
    expect(parseLength("100%")).toBeNull();
    expect(parseLength("0")).toBeNull();
    expect(parseLength("auto")).toBeNull();
    expect(parseViewBox("0,0 800 600")).toEqual({ x: 0, y: 0, width: 800, height: 600 });
    expect(parseViewBox("0 0 0 600")).toBeNull();
  });

  it("uses the viewBox when the size is relative", () => {
    expect(svgSize(root("100%", "100%", "0 0 800 600"))).toEqual({ width: 800, height: 600, viewBox: { x: 0, y: 0, width: 800, height: 600 }, declared: true });
    expect(svgSize(root("100%", "300", "0 0 800 600"))).toMatchObject({ width: 400, height: 300 });
    expect(svgSize(root(null, null, "0 0 24 24"))).toMatchObject({ width: 24, height: 24 });
  });

  it("converts physical units to CSS pixels", () => {
    const a4 = svgSize(root("210mm", "297mm", "0 0 210 297"));
    expect(a4.width).toBeCloseTo(793.7, 1);
    expect(a4.height).toBeCloseTo(1122.5, 1);
    expect(svgSize(root("400px", "200px", "0 0 400 200"))).toMatchObject({ width: 400, height: 200 });
    expect(svgSize(root("2em", "1em", null, "20"))).toMatchObject({ width: 40, height: 20 });
  });

  it("falls back to the browser default when nothing gives a size", () => {
    expect(svgSize(root(null, null, null))).toEqual({ width: 300, height: 150, viewBox: null, declared: false });
    expect(svgSize(root("50%", null, null))).toMatchObject({ width: 300, height: 150, declared: false });
  });

  it("scales exports keeping the shape and limits them by area", () => {
    expect(exportSize(svgSize(root("100%", "100%", "0 0 800 600")), 2)).toMatchObject({ width: 1600, height: 1200, reduced: false });
    expect(exportSize(svgSize(root("210mm", "297mm", "0 0 210 297")), 1)).toMatchObject({ width: 794, height: 1123, reduced: false });
    const wide = exportSize(svgSize(root("3000", "1000", "0 0 3000 1000")), 4);
    expect(wide.reduced).toBe(true);
    expect(wide.full).toEqual({ width: 12000, height: 4000 });
    expect(wide.width * wide.height).toBeLessThanOrEqual(maxCanvasPixels);
    expect(wide.width / wide.height).toBeCloseTo(3, 2);
  });
});

describe("namespaces", () => {
  it("adds the SVG and xlink namespaces when they are missing", () => {
    expect(withNamespaces('<svg viewBox="0 0 1 1"><use xlink:href="#a"/></svg>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1 1"><use xlink:href="#a"/></svg>',
    );
    const complete = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';
    expect(withNamespaces(complete)).toBe(complete);
  });
});

describe("number rounding", () => {
  it("keeps enough decimals for the drawing size and its transforms", () => {
    expect(decimalsFor(800)).toBe(2);
    expect(decimalsFor(3000)).toBe(2);
    expect(decimalsFor(24)).toBe(4);
    expect(decimalsFor(1)).toBe(5);
    expect(decimalsFor(800, 10)).toBe(3);
    expect(decimalsFor(800, 0.001)).toBe(2);
  });

  it("writes short numbers", () => {
    expect(shortNumber(1.23456, 2)).toBe("1.23");
    expect(shortNumber(0.5, 2)).toBe(".5");
    expect(shortNumber(-0.25, 2)).toBe("-.25");
    expect(shortNumber(-0.001, 2)).toBe("0");
    expect(shortNumber(10, 2)).toBe("10");
  });

  it("rounds path data without changing its commands", () => {
    expect(roundPathData("M 10.123456 20.987654 L 30.5 40 Z", 2)).toBe("M10.12 20.99L30.5 40Z");
    expect(roundPathData("m1.00001,2.0 0.333333-4.5 h-0.25 v1e2", 3)).toBe("m1 2 .333-4.5h-.25v100");
    expect(roundPathData("M0 0a10 10 0 0110 10", 2)).toBe("M0 0a10 10 0 0 1 10 10");
    expect(roundPathData("M0,0 A 25.555 25.555 -30 1 0 50.123 25.456", 1)).toBe("M0 0A25.6 25.6-30 1 0 50.1 25.5");
    expect(roundPathData("M0 0 C1.11111 2.22222 3.33333 4.44444 5.55555 6.66666 S7 8 9 10", 2)).toBe("M0 0C1.11 2.22 3.33 4.44 5.56 6.67S7 8 9 10");
  });

  it("leaves path data it cannot read exactly as it was", () => {
    expect(roundPathData("L0 0", 2)).toBeNull();
    expect(roundPathData("M0 0 X 1 2", 2)).toBeNull();
    expect(roundPathData("M0 0 a10 10 0 2 1 5 5", 2)).toBeNull();
    expect(roundPathData("M0", 2)).toBeNull();
    expect(roundPathData("", 2)).toBeNull();
  });

  it("rounds point lists and plain lengths only", () => {
    expect(roundNumberList("10.1234,20.5678 30.0001, 40", 2)).toBe("10.12 20.57 30 40");
    expect(roundNumberList("1 2 3", 2)).toBeNull();
    expect(roundLength("12.3456", 2)).toBe("12.35");
    expect(roundLength("12.3456px", 2)).toBeNull();
    expect(roundLength("50%", 2)).toBeNull();
  });

  it("measures how much a transform enlarges its content", () => {
    expect(transformScale("matrix(0.0015 0 0 0.0015 600 180)")).toBeCloseTo(0.0015, 10);
    expect(transformScale("scale(10)")).toBeCloseTo(10, 10);
    expect(transformScale("translate(5,5) scale(2, 3)")).toBeCloseTo(3, 10);
    expect(transformScale("rotate(45 10 10)")).toBeCloseTo(1, 10);
    expect(transformScale("skewX(45)")).toBeCloseTo((1 + Math.sqrt(5)) / 2, 10);
    expect(transformScale("rotate(45deg)")).toBeNull();
    expect(transformScale("scale(2) nonsense")).toBeNull();
  });
});
