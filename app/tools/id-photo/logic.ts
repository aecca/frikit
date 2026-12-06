import { type Crop, shownSize } from "~/lib/crop";
import type { Box, Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { parseNumber } from "~/lib/numbers";

type Unit = "mm" | "cm" | "in";
export type LengthUnit = "cm" | "mm";
type Guide = { top: number; bottom: number };
type Preset = { width: number; height: number; unit: "cm" | "in"; guide?: Guide };
type Grid = {
  sheet: Size;
  landscape: boolean;
  columns: number;
  rows: number;
  count: number;
  photos: Box[];
  lines: Box[];
};
export const outputs = ["sheet", "a4", "single"] as const;
export type Output = (typeof outputs)[number];
export const backdrops = ["original", "white", "gray", "blue"] as const;
export type Backdrop = (typeof backdrops)[number];

const backdropFills: Record<Backdrop, string | null> = {
  original: null,
  white: "#ffffff",
  gray: "#e6e7e9",
  blue: "#d7e6f5",
};

const dpi = 300;
export const millimetersPer: Record<Unit, number> = { mm: 1, cm: 10, in: 25.4 };
export const sideLimits = { min: 10, max: 200 };
const guideWidthShare = 0.7;
const blurryBelow = 200;

export const photoSheet = { width: 4 * millimetersPer.in, height: 6 * millimetersPer.in, margin: 3 };
export const a4 = { width: 210, height: 297 };
export const letter = { width: 215.9, height: 279.4 };
export const a4Margin = 10;
export const cutLine = { pixels: 2, points: 0.5, gray: 0.7 };

const usHeadShare = [0.5, 0.69] as const;
const usEyesFromBottom = [0.56, 0.69] as const;
const schengenFace = [32, 36] as const;
const schengenHeight = 45;

function middle([low, high]: readonly [number, number]) {
  return (low + high) / 2;
}

function guideAround(center: number, height: number): Guide {
  return { top: center - height / 2, bottom: center + height / 2 };
}

export const presetIds = ["30x40", "25x30", "35x45", "40x40", "2x2in"] as const;
export type PresetId = (typeof presetIds)[number];

export const presets: Record<PresetId, Preset> = {
  "30x40": { width: 3, height: 4, unit: "cm" },
  "25x30": { width: 2.5, height: 3, unit: "cm" },
  "35x45": {
    width: 3.5,
    height: 4.5,
    unit: "cm",
    guide: guideAround(0.5, middle(schengenFace) / schengenHeight),
  },
  "40x40": { width: 4, height: 4, unit: "cm" },
  "2x2in": {
    width: 2,
    height: 2,
    unit: "in",
    guide: guideAround(1 - middle(usEyesFromBottom), middle(usHeadShare)),
  },
};

export function presetSize(id: PresetId): Size {
  const preset = presets[id];
  const factor = millimetersPer[preset.unit];
  return { width: preset.width * factor, height: preset.height * factor };
}

function hundredths(value: number) {
  return Math.round(value * 100) / 100;
}

export function readLength(text: string, unit: LengthUnit, locale: string) {
  const value = parseNumber(text, locale);
  if (value === null) return null;
  const millimeters = hundredths(value * millimetersPer[unit]);
  return millimeters >= sideLimits.min && millimeters <= sideLimits.max ? millimeters : null;
}

export function customSize(width: string, height: string, unit: LengthUnit, locale: string): Size | null {
  const w = readLength(width, unit, locale);
  const h = readLength(height, unit, locale);
  return w === null || h === null ? null : { width: w, height: h };
}

export function convertLength(text: string, from: LengthUnit, to: LengthUnit, locale: string) {
  const value = parseNumber(text, locale);
  return value === null ? null : hundredths((value * millimetersPer[from]) / millimetersPer[to]);
}

export function pixels(millimeters: number) {
  return Math.max(1, Math.round((millimeters / millimetersPer.in) * dpi));
}

export function points(millimeters: number) {
  return (millimeters / millimetersPer.in) * 72;
}

export function photoPixels(photo: Size): Size {
  return { width: pixels(photo.width), height: pixels(photo.height) };
}

function turn(size: Size): Size {
  return { width: size.height, height: size.width };
}

function fit(area: Size, photo: Size, line: number) {
  const across = (room: number, side: number) => Math.max(0, Math.floor((room - line) / (side + line) + 1e-9));
  return { columns: across(area.width, photo.width), rows: across(area.height, photo.height) };
}

function gridFor(sheet: Size, area: Size, photo: Size, line: number, whole = false): Grid {
  const [portrait, landscape] = [false, true].map((turned) => ({
    landscape: turned,
    sheet: turned ? turn(sheet) : sheet,
    ...fit(turned ? turn(area) : area, photo, line),
  }));
  const best = landscape.columns * landscape.rows > portrait.columns * portrait.rows ? landscape : portrait;
  const count = best.columns * best.rows;
  if (count === 0) return { ...best, count, photos: [], lines: [] };
  const total = {
    width: best.columns * photo.width + (best.columns + 1) * line,
    height: best.rows * photo.height + (best.rows + 1) * line,
  };
  const place = (value: number) => (whole ? Math.floor(value) : value);
  const left = place((best.sheet.width - total.width) / 2);
  const top = place((best.sheet.height - total.height) / 2);
  const photos: Box[] = [];
  for (let row = 0; row < best.rows; row += 1) {
    for (let column = 0; column < best.columns; column += 1) {
      photos.push({
        x: left + line + column * (photo.width + line),
        y: top + line + row * (photo.height + line),
        width: photo.width,
        height: photo.height,
      });
    }
  }
  const lines: Box[] = [
    ...Array.from({ length: best.columns + 1 }, (_, index) => ({
      x: left + index * (photo.width + line),
      y: top,
      width: line,
      height: total.height,
    })),
    ...Array.from({ length: best.rows + 1 }, (_, index) => ({
      x: left,
      y: top + index * (photo.height + line),
      width: total.width,
      height: line,
    })),
  ];
  return { ...best, count, photos, lines };
}

export function photoSheetGrid(photo: Size) {
  const sheet = { width: pixels(photoSheet.width), height: pixels(photoSheet.height) };
  const margin = pixels(photoSheet.margin);
  const area = { width: sheet.width - 2 * margin, height: sheet.height - 2 * margin };
  return gridFor(sheet, area, photoPixels(photo), cutLine.pixels, true);
}

export function a4Grid(photo: Size) {
  const sheet = { width: points(a4.width), height: points(a4.height) };
  const area = {
    width: points(Math.min(a4.width, letter.width) - 2 * a4Margin),
    height: points(Math.min(a4.height, letter.height) - 2 * a4Margin),
  };
  return gridFor(sheet, area, { width: points(photo.width), height: points(photo.height) }, cutLine.points);
}

export function guideArea(guide: Guide, photo: Size): Box {
  const height = guide.bottom - guide.top;
  const width = (height * guideWidthShare * photo.height) / photo.width;
  return { x: (1 - width) / 2, y: guide.top, width, height };
}

export function sourceRegion(crop: Crop, preview: Size, source: Size, ratio: number): Box {
  const from = shownSize(preview, crop.rotation);
  const to = shownSize(source, crop.rotation);
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const center = { x: (crop.x + crop.width / 2) * scaleX, y: (crop.y + crop.height / 2) * scaleY };
  const width = Math.min((crop.width * scaleX + crop.height * scaleY * ratio) / 2, to.width, to.height * ratio);
  const height = width / ratio;
  return {
    x: clamp(center.x - width / 2, 0, to.width - width),
    y: clamp(center.y - height / 2, 0, to.height - height),
    width,
    height,
  };
}

export function isBlurry(region: Size, photo: Size) {
  return region.width / (photo.width / millimetersPer.in) < blurryBelow;
}

const jfifName = [0x4a, 0x46, 0x49, 0x46, 0x00];

function hasJfif(bytes: Uint8Array) {
  return (
    bytes.length >= 20 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    bytes[4] * 256 + bytes[5] >= 16 &&
    jfifName.every((byte, index) => bytes[6 + index] === byte)
  );
}

export function withJpegDpi(bytes: Uint8Array<ArrayBuffer>, resolution = dpi): Uint8Array<ArrayBuffer> {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const density = [resolution >> 8, resolution & 0xff];
  if (hasJfif(bytes)) {
    const copy = bytes.slice();
    copy[13] = 1;
    copy.set(density, 14);
    copy.set(density, 16);
    return copy;
  }
  const segment = [0xff, 0xe0, 0x00, 0x10, ...jfifName, 0x01, 0x02, 0x01, ...density, ...density, 0x00, 0x00];
  const result = new Uint8Array(bytes.length + segment.length);
  result.set(bytes.subarray(0, 2));
  result.set(segment, 2);
  result.set(bytes.subarray(2), 2 + segment.length);
  return result;
}

export function outputName(output: Output, photo: Size, words: { one: string; many: string }) {
  const size = `${Math.round(photo.width)}x${Math.round(photo.height)}mm`;
  if (output === "single") return `${words.one}-${size}.jpg`;
  if (output === "sheet") return `${words.many}-${size}-10x15.jpg`;
  return `${words.many}-${size}-a4.pdf`;
}

export function backdropFill(backdrop: Backdrop) {
  return backdropFills[backdrop];
}
