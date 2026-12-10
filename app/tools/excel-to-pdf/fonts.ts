import { StandardFontEmbedder, StandardFonts } from "pdf-lib";

export type Family = "sans" | "serif" | "mono";

export type Face = { family: Family; bold: boolean; italic: boolean };

type FontName = Parameters<typeof StandardFontEmbedder.for>[0];

function embedderOf(font: StandardFonts) {
  return StandardFontEmbedder.for(font as string as FontName);
}

const families: Record<Family, readonly [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

const serif =
  /^(?:times|cambria|georgia|garamond|book antiqua|palatino|bookman|century schoolbook|constantia|baskerville|bodoni|calisto|perpetua|rockwell|minion|sylfaen|liberation serif|dejavu serif|noto serif|pt serif|source serif|merriweather|playfair|lora|caladea)/i;

const mono =
  /^(?:courier|consolas|lucida console|lucida sans typewriter|menlo|monaco|cascadia|source code|fira code|fira mono|jetbrains|liberation mono|dejavu sans mono|roboto mono|ibm plex mono|andale mono|ocr)/i;

const stretches: readonly (readonly [RegExp, number])[] = [
  [/^aptos narrow/i, 0.9],
  [/narrow|condensed|compressed/i, 0.82],
  [/^(?:calibri|carlito|candara|corbel)/i, 0.9],
  [/^aptos/i, 0.97],
  [/^segoe ui/i, 0.96],
  [/^verdana/i, 1.1],
  [/^cambria/i, 1.04],
];

type Shape = { name: string; bold: boolean; italic: boolean };

const shapes = new WeakMap<Shape, { face: Face; stretch: number }>();

export function faceOf(font: Shape) {
  const known = shapes.get(font);
  if (known) return known;
  const family: Family = mono.test(font.name) ? "mono" : serif.test(font.name) ? "serif" : "sans";
  const stretch = family === "mono" ? 1 : (stretches.find(([pattern]) => pattern.test(font.name))?.[1] ?? 1);
  const found = { face: { family, bold: font.bold, italic: font.italic }, stretch };
  shapes.set(font, found);
  return found;
}

export function standardFont(face: Face) {
  return families[face.family][(face.bold ? 1 : 0) + (face.italic ? 2 : 0)];
}

const tables = new Map<StandardFonts, Map<number, number>>();

function widthTable(font: StandardFonts) {
  let table = tables.get(font);
  if (!table) {
    const embedder = embedderOf(font);
    table = new Map();
    for (const code of embedder.encoding.supportedCodePoints) {
      const glyph = embedder.encoding.encodeUnicodeCodePoint(code);
      table.set(code, (embedder.font.getWidthOfGlyph(glyph.name) || 0) / 1000);
    }
    tables.set(font, table);
  }
  return table;
}

export function textWidth(text: string, face: Face, size: number) {
  const table = widthTable(standardFont(face));
  let total = 0;
  for (let index = 0; index < text.length; index += 1) total += table.get(text.charCodeAt(index)) ?? 0;
  return total * size;
}

let charset: ReadonlySet<number> | null = null;

export function pdfCharset() {
  charset ??= new Set(embedderOf(StandardFonts.Helvetica).encoding.supportedCodePoints);
  return charset;
}
