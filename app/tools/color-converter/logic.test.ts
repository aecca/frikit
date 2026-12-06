import { describe, expect, it } from "vitest";
import { type Color, contrast, formatColor, hslToRgb, opaqueHex, oklchToRgb, parseColor, rgbToHsl, rgbToOklch, toSrgb } from "./logic";

function formatted(text: string) {
  const color = parseColor(text);
  return color && formatColor(color);
}

function color(text: string): Color {
  const parsed = parseColor(text);
  if (!parsed) throw new Error(`Not a color: ${text}`);
  return parsed;
}

describe("parseColor and formatColor", () => {
  it("converts a HEX color to every format", () => {
    expect(formatted("#0f766e")).toEqual({
      hex: "#0f766e",
      rgb: "rgb(15, 118, 110)",
      hsl: "hsl(175.3, 77.4%, 26.1%)",
      oklch: "oklch(51.09% 0.0861 186.39)",
    });
  });

  it("matches the published values of pure colors", () => {
    expect(formatted("#ff0000")).toEqual({
      hex: "#ff0000",
      rgb: "rgb(255, 0, 0)",
      hsl: "hsl(0, 100%, 50%)",
      oklch: "oklch(62.8% 0.2577 29.23)",
    });
    expect(formatted("#ffffff")?.oklch).toBe("oklch(100% 0 0)");
    expect(formatted("#000")?.oklch).toBe("oklch(0% 0 0)");
    expect(formatted("#808080")).toMatchObject({ hsl: "hsl(0, 0%, 50.2%)", oklch: "oklch(59.99% 0 0)" });
  });

  it("reads short, long and transparent HEX, with or without #", () => {
    expect(formatted("#F80")?.hex).toBe("#ff8800");
    expect(formatted("f80")?.hex).toBe("#ff8800");
    expect(formatted("#ff880080")).toEqual({
      hex: "#ff880080",
      rgb: "rgba(255, 136, 0, 0.502)",
      hsl: "hsla(32, 100%, 50%, 0.502)",
      oklch: "oklch(74.42% 0.1812 56.46 / 0.502)",
    });
    expect(formatted("#f808")?.hex).toBe("#ff880088");
    expect(formatted("#ff8800ff")?.hex).toBe("#ff8800");
  });

  it("reads rgb() in old and new syntax, with percentages and alpha", () => {
    for (const text of ["rgb(15, 118, 110)", "rgb(15 118 110)", "RGB( 15 ,118, 110 )", "15, 118, 110", "15 118 110", "rgb(15 118 110);"]) {
      expect(formatted(text)?.hex).toBe("#0f766e");
    }
    expect(formatted("rgba(255, 136, 0, .5)")?.rgb).toBe("rgba(255, 136, 0, 0.5)");
    expect(formatted("rgb(255 136 0 / 50%)")?.hex).toBe("#ff880080");
    expect(formatted("rgb(100%, 50%, 0%)")?.hex).toBe("#ff8000");
    expect(formatted("rgb(300, -20, 0)")?.hex).toBe("#ff0000");
  });

  it("reads hsl() with any hue unit", () => {
    for (const text of ["hsl(175.3, 77.4%, 26.1%)", "hsl(175.3 77.4% 26.1%)", "hsl(175.3deg 77.4 26.1)", "hsla(175.3, 77.4%, 26.1%, 1)"]) {
      expect(formatted(text)?.hex).toBe("#0f766e");
    }
    expect(formatted("hsl(0.5turn 100% 50%)")?.hex).toBe("#00ffff");
    expect(formatted("hsl(200grad 100% 50%)")?.hex).toBe("#00ffff");
    expect(formatted("hsl(3.14159rad 100% 50%)")?.hex).toBe("#00ffff");
    expect(formatted("hsl(-120, 100%, 50%)")?.hex).toBe("#0000ff");
    expect(formatted("hsl(none 0% 50% / 0.25)")?.rgb).toBe("rgba(128, 128, 128, 0.25)");
  });

  it("reads oklch() with numbers or percentages", () => {
    expect(formatted("oklch(51.09% 0.0861 186.39)")?.hex).toBe("#0f766e");
    expect(formatted("oklch(0.5109 0.0861 186.39deg)")?.hex).toBe("#0f766e");
    expect(formatted("oklch(51.09% 21.525% 186.39)")?.hex).toBe("#0f766e");
    expect(formatted("oklch(62.8% 0.2577 29.23 / 0.5)")?.rgb).toBe("rgba(255, 0, 0, 0.5)");
    expect(formatted("oklch(70% 0 none)")?.oklch).toBe("oklch(70% 0 0)");
  });

  it("keeps an OKLCH outside sRGB and gives the closest sRGB color for the rest", () => {
    const wide = color("oklch(70% 0.4 145)");
    expect(wide.inGamut).toBe(false);
    expect(formatColor(wide).oklch).toBe("oklch(70% 0.4 145)");
    const fitted = rgbToOklch(wide.rgb);
    expect(fitted.l).toBeCloseTo(0.7, 1);
    expect(Math.abs(fitted.h - 145)).toBeLessThan(5);
    expect(fitted.c).toBeLessThan(0.4);
    for (const channel of [wide.rgb.r, wide.rgb.g, wide.rgb.b]) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
    expect(color("oklch(62.8% 0.2577 29.23)").inGamut).toBe(true);
    expect(color("oklch(120% 0.1 20)")).toMatchObject({ rgb: { r: 1, g: 1, b: 1 }, inGamut: false });
    expect(color("oklch(0% 0.2 20)").rgb).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("rejects anything else", () => {
    for (const text of ["", "  ", "red", "#12", "#12345", "#ggg", "rgb(1, 2)", "rgb(1 2 3 4)", "rgb(1, 2, 3, 4, 5)", "hsl(a, b, c)", "oklch(50%)", "cmyk(0, 0, 0, 0)", "rgb(1 2 3 / 4 / 5)", "1, 2"]) {
      expect(parseColor(text)).toBeNull();
    }
  });
});

describe("round trips", () => {
  it("gives back the same color through RGB and HSL text, and within one step through OKLCH", () => {
    let seed = 7;
    for (let index = 0; index < 3000; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const hex = `#${(seed >>> 8).toString(16).padStart(6, "0")}`;
      const text = formatColor(color(hex));
      expect(formatted(text.hsl)?.hex).toBe(hex);
      expect(formatted(text.rgb)?.hex).toBe(hex);
      const back = color(text.oklch).rgb;
      const expected = color(hex).rgb;
      for (const channel of ["r", "g", "b"] as const) expect(Math.abs(back[channel] - expected[channel]) * 255).toBeLessThanOrEqual(1);
    }
  });

  it("converts between the color spaces both ways", () => {
    const rgb = { r: 0.2, g: 0.5, b: 0.8 };
    const back = oklchToRgb(rgbToOklch(rgb));
    expect(back.r).toBeCloseTo(0.2, 6);
    expect(back.g).toBeCloseTo(0.5, 6);
    expect(back.b).toBeCloseTo(0.8, 6);
    const hsl = rgbToHsl(rgb);
    const again = hslToRgb(hsl.h, hsl.s, hsl.l);
    expect(again.r).toBeCloseTo(0.2, 9);
    expect(again.b).toBeCloseTo(0.8, 9);
    expect(toSrgb({ l: 0, c: 0.2, h: 30 })).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("opaqueHex", () => {
  it("drops the alpha, for the color picker", () => {
    expect(opaqueHex(color("#ff880080"))).toBe("#ff8800");
  });
});

describe("contrast", () => {
  it("gives the WCAG ratio and levels", () => {
    expect(contrast(color("#000"), color("#fff"))).toEqual({ ratio: 21, aa: { normal: true, large: true }, aaa: { normal: true, large: true } });
    expect(contrast(color("#fff"), color("#fff"))).toEqual({ ratio: 1, aa: { normal: false, large: false }, aaa: { normal: false, large: false } });
    expect(contrast(color("#0f766e"), color("#ffffff"))).toEqual({
      ratio: 5.47,
      aa: { normal: true, large: true },
      aaa: { normal: false, large: true },
    });
    expect(contrast(color("#ffffff"), color("#0f766e")).ratio).toBe(5.47);
  });

  it("never rounds a failing ratio up to a passing one", () => {
    const result = contrast(color("#777777"), color("#ffffff"));
    expect(result.ratio).toBe(4.47);
    expect(result.aa.normal).toBe(false);
    expect(result.aa.large).toBe(true);
    expect(contrast(color("#767676"), color("#ffffff"))).toMatchObject({ ratio: 4.54, aa: { normal: true } });
  });

  it("lays transparent colors over the background, and the background over white", () => {
    expect(contrast(color("rgba(0, 0, 0, 0)"), color("#ffffff")).ratio).toBe(1);
    expect(contrast(color("#00000080"), color("#ffffff")).ratio).toBe(contrast(color("#7f7f7f"), color("#ffffff")).ratio);
    expect(contrast(color("#000"), color("#00000000")).ratio).toBe(21);
  });
});

describe("hsl text", () => {
  it("keeps the numbers that were typed", () => {
    expect(formatted("hsl(220 90% 56%)")?.hsl).toBe("hsl(220, 90%, 56%)");
    expect(formatted("hsl(220 90% 56%)")?.hex).toBe("#2a6df4");
  });
});
