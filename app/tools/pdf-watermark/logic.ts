import {
  degrees,
  drawText,
  PDFDocument,
  type PDFFont,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
  StandardFonts,
} from "pdf-lib";
import type { Box, Point, Size } from "~/lib/geometry";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";

export type Spot = "top-left" | "top" | "top-right" | "left" | "center" | "right" | "bottom-left" | "bottom" | "bottom-right";
export type Layout = { size: number; angle: number; spot: Spot; mosaic: boolean };
export type WatermarkOptions = Layout & { text: string; opacity: number; pages: readonly number[] };

export const spots: Spot[] = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"];
export const watermarkGray = 0.5;
const tallest = 0.3;
const mosaicScale = 0.4;
const edge = 0.05;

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

function turnOf(angle: number) {
  const radians = (angle * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

function bounds(width: number, height: number, angle: number): Size {
  const { cos, sin } = turnOf(angle);
  return {
    width: Math.abs(cos) * width + Math.abs(sin) * height,
    height: Math.abs(sin) * width + Math.abs(cos) * height,
  };
}

export function fitWatermark(page: Size, text: Size, angle: number, size: number) {
  const { cos, sin } = turnOf(angle);
  const ratio = text.height / text.width;
  const across = Math.abs(cos) + Math.abs(sin) * ratio;
  const down = Math.abs(sin) + Math.abs(cos) * ratio;
  const longest = Math.min(page.width / across, page.height / down);
  return Math.min((longest * size) / text.width, (Math.min(page.width, page.height) * tallest) / text.height);
}

export function spotCenter(page: Size, box: Size, spot: Spot): Point {
  const cell = spots.indexOf(spot);
  const row = Math.floor(cell / 3);
  const column = cell % 3;
  const margin = Math.min(page.width, page.height) * edge;
  const wide = box.width > page.width - 2 * margin;
  const tall = box.height > page.height - 2 * margin;
  const x = column === 1 || wide ? page.width / 2 : column === 0 ? margin + box.width / 2 : page.width - margin - box.width / 2;
  const y = row === 1 || tall ? page.height / 2 : row === 2 ? margin + box.height / 2 : page.height - margin - box.height / 2;
  return { x, y };
}

function mosaicCenters(page: Size, width: number, height: number, angle: number) {
  const { cos, sin } = turnOf(angle);
  const box = bounds(width, height, angle);
  const along = width + height * 3;
  const between = height * 5;
  const reach = Math.hypot(page.width, page.height) / 2;
  const columns = Math.ceil(reach / along) + 1;
  const rows = Math.ceil(reach / between) + 1;
  const centers: Point[] = [];
  for (let row = -rows; row <= rows; row += 1) {
    const offset = Math.abs(row) % 2 === 1 ? along / 2 : 0;
    for (let column = -columns; column <= columns; column += 1) {
      const u = column * along + offset;
      const v = row * between;
      const x = page.width / 2 + u * cos - v * sin;
      const y = page.height / 2 + u * sin + v * cos;
      const inside = x + box.width / 2 > 0 && x - box.width / 2 < page.width && y + box.height / 2 > 0 && y - box.height / 2 < page.height;
      if (inside) centers.push({ x, y });
    }
  }
  return centers;
}

export function markOrigin(center: Point, angle: number, width: number, height: number): Point {
  const { cos, sin } = turnOf(angle);
  return { x: center.x - (cos * width - sin * height) / 2, y: center.y - (sin * width + cos * height) / 2 };
}

export function watermarkMarks(page: Size, text: Size, layout: Layout) {
  const fontSize = fitWatermark(page, text, layout.angle, layout.mosaic ? layout.size * mosaicScale : layout.size);
  const width = text.width * fontSize;
  const height = text.height * fontSize;
  const centers = layout.mosaic
    ? mosaicCenters(page, width, height, layout.angle)
    : [spotCenter(page, bounds(width, height, layout.angle), layout.spot)];
  return { fontSize, origins: centers.map((center) => markOrigin(center, layout.angle, width, height)) };
}

export function toUserSpace(box: Box, turn: number, point: Point): Point {
  if (turn === 90) return { x: box.x + box.width - point.y, y: box.y + point.x };
  if (turn === 180) return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
  if (turn === 270) return { x: box.x + point.y, y: box.y + box.height - point.x };
  return { x: box.x + point.x, y: box.y + point.y };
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
  const encoded = font.encodeText(options.text);
  const color = rgb(watermarkGray, watermarkGray, watermarkGray);
  const pages = document.getPages();
  for (const index of new Set(options.pages)) {
    const page = pages[index];
    if (!page) continue;
    const { box, angle } = pageFrame(page);
    const turn = normalizeRotation(angle);
    const { fontSize, origins } = watermarkMarks(shownSize(box, turn), text, options);
    const fontKey = page.node.newFontDictionary(font.name, font.ref);
    const state = page.node.newExtGState("GS", document.context.obj({ Type: "ExtGState", ca: options.opacity, CA: options.opacity }));
    const marks = origins.flatMap((origin) => {
      const at = toUserSpace(box, turn, origin);
      return drawText(encoded, {
        color,
        font: fontKey,
        size: fontSize,
        rotate: degrees(options.angle + turn),
        xSkew: degrees(0),
        ySkew: degrees(0),
        x: at.x,
        y: at.y,
      });
    });
    page.pushOperators(pushGraphicsState(), setGraphicsState(state), ...marks, popGraphicsState());
  }
  return document.save();
}
