import { describe, expect, it } from "vitest";
import { isValidSvg, optimizeSvg, parseSvgDimensions, sampleSvg, sanitizeSvg } from "./logic";

describe("svg-converter logic", () => {
  it("parses dimensions from width/height and viewBox", () => {
    expect(parseSvgDimensions(sampleSvg)).toEqual({ width: 240, height: 160 });
    expect(parseSvgDimensions('<svg viewBox="0 0 800 400"></svg>')).toEqual({ width: 800, height: 400 });
    expect(isValidSvg(sampleSvg)).toBe(true);
    expect(isValidSvg("<div>no</div>")).toBe(false);
  });

  it("optimizes SVG markup and strips unsafe scripts", () => {
    const messy = `<?xml version="1.0"?>
      <!-- comment -->
      <svg xmlns="http://www.w3.org/2000/svg" inkscape:version="1.2" viewBox="0 0 10 10">
        <metadata><rdf:RDF/></metadata>
        <script>alert(1)</script>
        <path d="M 1.23456 2.98765" onclick="evil()" />
      </svg>`;
    const optimized = optimizeSvg(messy, 2);
    expect(optimized).not.toContain("<!--");
    expect(optimized).not.toContain("metadata");
    expect(optimized).not.toContain("inkscape:");
    expect(optimized).not.toContain("<script>");
    expect(optimized).not.toContain("onclick");
    expect(optimized).toContain("1.23");
    expect(sanitizeSvg(messy)).not.toContain("alert(1)");
  });
});
