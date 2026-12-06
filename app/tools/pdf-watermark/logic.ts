import { degrees, PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";
import { baseName } from "~/lib/files";
import type { Box, Size } from "~/lib/geometry";
import type { Lang } from "~/lib/paths";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";

export type Layout = "diagonal" | "horizontal";
export type WatermarkOptions = { text: string; layout: Layout; size: number; opacity: number };

export const watermarkGray = 0.5;
const tallest = 0.3;

const suffixes: Record<Lang, string> = { es: "-marca-de-agua", pt: "-marca-dagua", en: "-watermarked" };

export function watermarkName(fileName: string, lang: Lang) {
  return `${baseName(fileName)}${suffixes[lang]}.pdf`;
}

export function cleanText(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function unsupportedCharacters(font: PDFFont, text: string) {
  const unsupported = new Set<string>();
  for (const character of text) {
    try {
      font.encodeText(character);
    } catch {
      unsupported.add(character);
    }
  }
  return [...unsupported];
}

export function measureText(font: PDFFont, text: string): Size {
  return { width: font.widthOfTextAtSize(text, 1), height: font.heightAtSize(1, { descender: false }) };
}

export function fitWatermark(page: Size, text: Size, layout: Layout, size: number) {
  const angle = layout === "diagonal" ? (Math.atan2(page.height, page.width) * 180) / Math.PI : 0;
  const span = layout === "diagonal" ? Math.hypot(page.width, page.height) : page.width;
  const fontSize = Math.min((span * size) / text.width, (Math.min(page.width, page.height) * tallest) / text.height);
  return { angle, fontSize };
}

export function placeText(box: Box, turn: number, angle: number, width: number, height: number) {
  const rotation = angle + turn;
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: box.x + box.width / 2 - (cos * width - sin * height) / 2,
    y: box.y + box.height / 2 - (sin * width + cos * height) / 2,
    rotation,
  };
}

let measuringFont: Promise<PDFFont> | undefined;

export function watermarkFont() {
  measuringFont ??= PDFDocument.create().then((document) => document.embedFont(StandardFonts.HelveticaBold));
  return measuringFont;
}

export async function addWatermark(source: Uint8Array, options: WatermarkOptions) {
  const document = await loadPdf(source);
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  const text = measureText(font, options.text);
  for (const page of document.getPages()) {
    const { box, angle } = pageFrame(page);
    const turn = normalizeRotation(angle);
    const fit = fitWatermark(shownSize(box, turn), text, options.layout, options.size);
    const spot = placeText(box, turn, fit.angle, text.width * fit.fontSize, text.height * fit.fontSize);
    page.drawText(options.text, {
      x: spot.x,
      y: spot.y,
      size: fit.fontSize,
      font,
      color: rgb(watermarkGray, watermarkGray, watermarkGray),
      opacity: options.opacity,
      rotate: degrees(spot.rotation),
    });
  }
  return document.save();
}
