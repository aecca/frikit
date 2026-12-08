import { StandardFonts } from "pdf-lib";

export type FontFamily = "sans" | "serif" | "mono";
export type TextAlign = "left" | "center" | "right";
export type Face = { font: FontFamily; bold: boolean; italic: boolean };

type Family = { css: string; ascent: number; descent: number; faces: [StandardFonts, StandardFonts, StandardFonts, StandardFonts] };

export const lineHeight = 1.25;
export const fontFamilies: readonly FontFamily[] = ["sans", "serif", "mono"];
export const alignments: readonly TextAlign[] = ["left", "center", "right"];

const families: Record<FontFamily, Family> = {
  sans: {
    css: "Helvetica, Arial, sans-serif",
    ascent: 0.718,
    descent: 0.207,
    faces: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  },
  serif: {
    css: '"Times New Roman", Times, serif',
    ascent: 0.683,
    descent: 0.217,
    faces: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  },
  mono: {
    css: '"Courier New", Courier, monospace',
    ascent: 0.629,
    descent: 0.157,
    faces: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
  },
};

const shifts = new Map<string, number>();

export const alignShare: Record<TextAlign, number> = { left: 0, center: 0.5, right: 1 };

export function standardFont({ font, bold, italic }: Face) {
  return families[font].faces[(bold ? 1 : 0) + (italic ? 2 : 0)];
}

export function cssFamily(font: FontFamily) {
  return families[font].css;
}

export function baselineOf(font: FontFamily) {
  const { ascent, descent } = families[font];
  return (lineHeight - ascent - descent) / 2 + ascent;
}

export function baselineShift(face: Face) {
  const key = `${face.font}-${face.bold}-${face.italic}`;
  const known = shifts.get(key);
  if (known !== undefined) return known;
  let shift = 0;
  const context = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (context) {
    context.font = `${face.italic ? "italic " : ""}${face.bold ? "700" : "400"} 100px ${cssFamily(face.font)}`;
    const metrics = context.measureText("Hg");
    const ascent = metrics.fontBoundingBoxAscent / 100;
    const descent = metrics.fontBoundingBoxDescent / 100;
    if (Number.isFinite(ascent) && Number.isFinite(descent) && ascent > 0) shift = baselineOf(face.font) - ((lineHeight - ascent - descent) / 2 + ascent);
  }
  shifts.set(key, shift);
  return shift;
}
