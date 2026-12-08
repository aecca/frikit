import * as mupdf from "mupdf";
import { withDocument } from "./document";

export type LineFamily = "sans" | "serif" | "mono";

export type PdfLine = {
  text: string;
  box: [number, number, number, number];
  base: [number, number];
  dir: [number, number];
  size: number;
  family: LineFamily;
  bold: boolean;
  italic: boolean;
  similar: boolean;
  color: string;
  background: string;
  overImage: boolean;
};

export type PageLines = { width: number; height: number; lines: PdfLine[]; scanned: boolean };

type Glyph = { char: string; origin: mupdf.Point; font: mupdf.Font; size: number; quad: mupdf.Quad; color: mupdf.Color };
type Rect = [number, number, number, number];

const textOptions = "preserve-images";
const scale = 1.5;
const standard = /helvetica|arial|arimo|liberationsans|nimbussans|times|tinos|liberationserif|nimbusrom|courier|cousine|liberationmono|nimbusmono/;
const monospaced = /courier|mono|consol|menlo|cousine|inconsolata|typewriter/;
const serifed = /times|roman|serif|georgia|garamond|cambria|palatino|minion|tinos|caslon|baskerville|bookman|century|didot|bodoni/;
const sansNames = /sans|arial|helvet|grotesk|gothic|calibri|verdana|tahoma|segoe|roboto|lato|montserrat|futura|frutiger|myriad|univers|avenir|trebuchet|candara|corbel|ubuntu|poppins|nunito|raleway|geneva/;

function hex(value: number) {
  return Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, "0");
}

function colorOf(color: mupdf.Color) {
  if (color.length === 1) return `#${hex(color[0]).repeat(3)}`;
  if (color.length === 4) {
    const [c, m, y, k] = color;
    return `#${hex((1 - c) * (1 - k))}${hex((1 - m) * (1 - k))}${hex((1 - y) * (1 - k))}`;
  }
  return `#${hex(color[0])}${hex(color[1])}${hex(color[2])}`;
}

function mostCommon<T>(values: T[], keyOf: (value: T) => string) {
  const counts = new Map<string, { value: T; count: number }>();
  for (const value of values) {
    const key = keyOf(value);
    const found = counts.get(key);
    if (found) found.count += 1;
    else counts.set(key, { value, count: 1 });
  }
  let best: { value: T; count: number } | undefined;
  for (const entry of counts.values()) if (!best || entry.count > best.count) best = entry;
  return best?.value;
}

export function faceOf(name: string, flags: { mono: boolean; serif: boolean; bold: boolean; italic: boolean }) {
  const plain = name
    .replace(/^[A-Z]{6}\+/, "")
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  const sans = sansNames.test(plain);
  const family: LineFamily = monospaced.test(plain) || flags.mono ? "mono" : !sans && (serifed.test(plain) || flags.serif) ? "serif" : "sans";
  return {
    family,
    bold: flags.bold || /bold|black|heavy|semibold|demi/.test(plain),
    italic: flags.italic || /italic|oblique/.test(plain),
    similar: standard.test(plain),
  };
}

function quadBox(quad: mupdf.Quad): Rect {
  const xs = [quad[0], quad[2], quad[4], quad[6]];
  const ys = [quad[1], quad[3], quad[5], quad[7]];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function union(rects: Rect[]): Rect {
  return [Math.min(...rects.map((rect) => rect[0])), Math.min(...rects.map((rect) => rect[1])), Math.max(...rects.map((rect) => rect[2])), Math.max(...rects.map((rect) => rect[3]))];
}

function overlap(a: Rect, b: Rect) {
  const width = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const height = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return width > 0 && height > 0 ? width * height : 0;
}

function area(rect: Rect) {
  return Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1]);
}

function backgroundIn(pixmap: mupdf.Pixmap, rect: Rect) {
  const pixels = pixmap.getPixels();
  const stride = pixmap.getStride();
  const channels = pixmap.getNumberOfComponents();
  const left = Math.max(0, Math.floor(rect[0] * scale - pixmap.getX()));
  const top = Math.max(0, Math.floor(rect[1] * scale - pixmap.getY()));
  const right = Math.min(pixmap.getWidth(), Math.ceil(rect[2] * scale - pixmap.getX()));
  const bottom = Math.min(pixmap.getHeight(), Math.ceil(rect[3] * scale - pixmap.getY()));
  const bins = new Map<number, { count: number; sum: [number, number, number] }>();
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const at = y * stride + x * channels;
      const red = pixels[at];
      const green = pixels[at + 1];
      const blue = pixels[at + 2];
      const key = ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3);
      const bin = bins.get(key);
      if (bin) {
        bin.count += 1;
        bin.sum[0] += red;
        bin.sum[1] += green;
        bin.sum[2] += blue;
      } else bins.set(key, { count: 1, sum: [red, green, blue] });
    }
  }
  let best: { count: number; sum: [number, number, number] } | undefined;
  for (const bin of bins.values()) if (!best || bin.count > best.count) best = bin;
  if (!best) return "#ffffff";
  const [red, green, blue] = best.sum.map((value) => value / best.count / 255);
  return colorOf([red, green, blue]);
}

function readGlyphs(text: mupdf.StructuredText) {
  const lines: { glyphs: Glyph[]; dir: mupdf.Point }[] = [];
  const images: Rect[] = [];
  let current: { glyphs: Glyph[]; dir: mupdf.Point } | undefined;
  text.walk({
    onImageBlock(bbox) {
      images.push([bbox[0], bbox[1], bbox[2], bbox[3]]);
    },
    beginLine(_bbox, _wmode, direction) {
      current = { glyphs: [], dir: direction };
    },
    onChar(char, origin, font, size, quad, color) {
      current?.glyphs.push({ char, origin, font, size, quad, color });
    },
    endLine() {
      if (current) lines.push(current);
      current = undefined;
    },
  });
  return { lines, images };
}

function lineOf(glyphs: Glyph[], dir: mupdf.Point, images: Rect[], pixmap: mupdf.Pixmap, bounds: Rect): PdfLine | null {
  let first = 0;
  let last = glyphs.length - 1;
  while (first <= last && !glyphs[first].char.trim()) first += 1;
  while (last >= first && !glyphs[last].char.trim()) last -= 1;
  if (first > last) return null;
  const kept = glyphs.slice(first, last + 1);
  const rect = union(kept.map((glyph) => quadBox(glyph.quad)));
  const font = mostCommon(kept, (glyph) => glyph.font.getName())?.font ?? kept[0].font;
  const face = faceOf(font.getName(), { mono: font.isMono(), serif: font.isSerif(), bold: font.isBold(), italic: font.isItalic() });
  const size = mostCommon(kept, (glyph) => glyph.size.toFixed(1))?.size ?? kept[0].size;
  const color = mostCommon(kept.map((glyph) => colorOf(glyph.color)), (value) => value) ?? "#000000";
  const [x0, y0, x1, y1] = bounds;
  const width = x1 - x0;
  const height = y1 - y0;
  const length = Math.hypot(dir[0], dir[1]) || 1;
  return {
    text: kept.map((glyph) => glyph.char).join(""),
    box: [(rect[0] - x0) / width, (rect[1] - y0) / height, (rect[2] - x0) / width, (rect[3] - y0) / height],
    base: [(kept[0].origin[0] - x0) / width, (kept[0].origin[1] - y0) / height],
    dir: [dir[0] / length, dir[1] / length],
    size: Math.round(size * 10) / 10,
    ...face,
    color,
    background: backgroundIn(pixmap, [rect[0] - 1, rect[1] - 1, rect[2] + 1, rect[3] + 1]),
    overImage: images.some((image) => overlap(image, rect) > area(rect) * 0.5),
  };
}

export function pageLines(page: mupdf.PDFPage): PageLines {
  const bounds = page.getBounds();
  const [x0, y0, x1, y1] = bounds;
  const list = page.toDisplayList(false);
  const text = list.toStructuredText(textOptions);
  const pixmap = list.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false);
  try {
    const { lines, images } = readGlyphs(text);
    const found = lines.flatMap(({ glyphs, dir }) => lineOf(glyphs, dir, images, pixmap, [x0, y0, x1, y1]) ?? []);
    const covered = images.reduce((total, image) => total + area(image), 0);
    const scanned = found.length === 0 && covered > (x1 - x0) * (y1 - y0) * 0.5;
    return { width: x1 - x0, height: y1 - y0, lines: found, scanned };
  } finally {
    pixmap.destroy();
    text.destroy();
    list.destroy();
  }
}

export function readLines(data: Uint8Array, index: number) {
  return withDocument(data, undefined, (document) => {
    const page = document.loadPage(index);
    try {
      return pageLines(page);
    } finally {
      page.destroy();
    }
  });
}
