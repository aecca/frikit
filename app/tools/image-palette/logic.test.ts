import { describe, expect, it } from "vitest";
import { extractPalette, isLightColor, paletteCss, rgbToHex, rgbToHsl } from "./logic";

describe("image-palette logic", () => {
  it("converts RGB to HEX and HSL accurately", () => {
    expect(rgbToHex(255, 102, 0)).toBe("#FF6600");
    expect(rgbToHsl(255, 0, 0)).toBe("hsl(0, 100%, 50%)");
    expect(isLightColor(245, 245, 245)).toBe(true);
    expect(isLightColor(20, 20, 30)).toBe(false);
  });

  it("extracts dominant colors ordered by coverage", () => {
    const pixels = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 70; i += 1) {
      pixels[i * 4] = 220;
      pixels[i * 4 + 1] = 30;
      pixels[i * 4 + 2] = 40;
      pixels[i * 4 + 3] = 255;
    }
    for (let i = 70; i < 100; i += 1) {
      pixels[i * 4] = 20;
      pixels[i * 4 + 1] = 110;
      pixels[i * 4 + 2] = 230;
      pixels[i * 4 + 3] = 255;
    }
    const swatches = extractPalette(pixels, 2);
    expect(swatches).toHaveLength(2);
    expect(swatches[0].hex).toBe("#DC1E28");
    expect(swatches[1].hex).toBe("#146EE6");
    expect(paletteCss(swatches)).toContain("--color-1: #DC1E28;");
  });
});
