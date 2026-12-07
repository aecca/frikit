import * as mupdf from "mupdf";
import { withDocument } from "./document";

export type LayoutBox = [number, number, number, number];

type LayoutWord = { text: string; box: LayoutBox; base: number; size: number; bold: boolean; mono: boolean };

export type LayoutPage = { width: number; height: number; words: LayoutWord[]; rules: LayoutBox[]; images: number };

type Face = { bold: boolean; mono: boolean };

type Point = [number, number];

const thinRule = 3;

function transform(ctm: mupdf.Matrix, x: number, y: number): Point {
  return [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
}

function boundsOf(points: Point[]): LayoutBox {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function lightness(color: number[]) {
  if (color.length === 1) return color[0];
  if (color.length === 4) return (1 - color[3]) * (1 - (color[0] + color[1] + color[2]) / 3);
  if (color.length >= 3) return 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  return 0;
}

function subpaths(path: mupdf.Path, ctm: mupdf.Matrix) {
  const result: { points: Point[]; curved: boolean; closed: boolean }[] = [];
  let current: (typeof result)[number] | undefined;
  path.walk({
    moveTo(x, y) {
      current = { points: [transform(ctm, x, y)], curved: false, closed: false };
      result.push(current);
    },
    lineTo(x, y) {
      current?.points.push(transform(ctm, x, y));
    },
    curveTo(_x1, _y1, _x2, _y2, x3, y3) {
      if (!current) return;
      current.curved = true;
      current.points.push(transform(ctm, x3, y3));
    },
    closePath() {
      if (current) current.closed = true;
    },
  });
  return result;
}

function rectangle(points: Point[]): LayoutBox | null {
  const corners = points.filter((point, index) => index === 0 || Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) > 0.01);
  if (corners.length === 5 && Math.hypot(corners[0][0] - corners[4][0], corners[0][1] - corners[4][1]) < 0.01) corners.pop();
  if (corners.length !== 4) return null;
  for (let index = 0; index < 4; index += 1) {
    const [ax, ay] = corners[index];
    const [bx, by] = corners[(index + 1) % 4];
    if (Math.abs(ax - bx) > 0.1 && Math.abs(ay - by) > 0.1) return null;
  }
  return boundsOf(corners);
}

class RuleReader {
  rules: LayoutBox[] = [];
  images: LayoutBox[] = [];

  segment(a: Point, b: Point, width: number) {
    const half = Math.max(0.25, width / 2);
    if (Math.abs(a[1] - b[1]) < 0.3) this.rules.push([Math.min(a[0], b[0]), a[1] - half, Math.max(a[0], b[0]), a[1] + half]);
    else if (Math.abs(a[0] - b[0]) < 0.3) this.rules.push([a[0] - half, Math.min(a[1], b[1]), a[0] + half, Math.max(a[1], b[1])]);
  }

  stroke(path: mupdf.Path, ctm: mupdf.Matrix, width: number) {
    for (const sub of subpaths(path, ctm)) {
      if (sub.curved) continue;
      const points = sub.closed && sub.points.length > 2 ? [...sub.points, sub.points[0]] : sub.points;
      for (let index = 1; index < points.length; index += 1) this.segment(points[index - 1], points[index], width);
    }
  }

  fill(path: mupdf.Path, ctm: mupdf.Matrix) {
    for (const sub of subpaths(path, ctm)) {
      if (sub.curved) continue;
      const box = rectangle(sub.points);
      if (!box) continue;
      const width = box[2] - box[0];
      const height = box[3] - box[1];
      if (Math.min(width, height) <= thinRule && Math.max(width, height) >= 3 * Math.min(width, height) && Math.max(width, height) > 2) this.rules.push(box);
    }
  }
}

function lineWidth(stroke: mupdf.StrokeState, ctm: mupdf.Matrix) {
  return stroke.getLineWidth() * (Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) || 1);
}

function readRules(page: mupdf.PDFPage, shift: mupdf.Matrix) {
  const reader = new RuleReader();
  const device = new mupdf.Device({
    fillPath(path, _evenOdd, ctm, colorspace, color, alpha) {
      if (alpha > 0.1 && lightness(color) < 0.92) reader.fill(path, ctm);
      path.destroy();
      colorspace.destroy();
    },
    strokePath(path, stroke, ctm, colorspace, color, alpha) {
      if (alpha > 0.1 && lightness(color) < 0.92) reader.stroke(path, ctm, lineWidth(stroke, ctm));
      path.destroy();
      stroke.destroy();
      colorspace.destroy();
    },
    fillImage(image, ctm) {
      reader.images.push(boundsOf([transform(ctm, 0, 0), transform(ctm, 1, 0), transform(ctm, 0, 1), transform(ctm, 1, 1)]));
      image.destroy();
    },
  });
  try {
    page.run(device, shift);
    device.close();
  } finally {
    device.destroy();
  }
  return reader;
}

function faceOf(font: mupdf.Font, faces: Map<number, Face>) {
  let face = faces.get(font.pointer);
  if (!face) {
    const name = font.getName().replace(/^[A-Z]{6}\+/, "");
    face = {
      bold: font.isBold() || /bold|black|heavy|semibold|demi/i.test(name),
      mono: font.isMono() || /mono|courier|consol/i.test(name),
    };
    faces.set(font.pointer, face);
  }
  return face;
}

function readWords(page: mupdf.PDFPage, dx: number, dy: number) {
  const structured = page.toStructuredText("preserve-whitespace");
  const words: LayoutWord[] = [];
  const faces = new Map<number, Face>();
  let horizontal = true;
  let word: LayoutWord | undefined;

  function finish() {
    if (word) words.push(word);
    word = undefined;
  }

  try {
    structured.walk({
      beginLine(_bbox, wmode, dir) {
        finish();
        horizontal = wmode === 0 && dir[0] > 0.99 && Math.abs(dir[1]) < 0.02;
      },
      onChar(c, origin, font, size, quad) {
        const face = faceOf(font, faces);
        font.destroy();
        if (!horizontal || !c.trim() || size <= 0) {
          finish();
          return;
        }
        const box: LayoutBox = [
          Math.min(quad[0], quad[4]) - dx,
          Math.min(quad[1], quad[3]) - dy,
          Math.max(quad[2], quad[6]) - dx,
          Math.max(quad[5], quad[7]) - dy,
        ];
        const base = origin[1] - dy;
        if (word) {
          const gap = box[0] - word.box[2];
          if (gap > size * 0.2 || gap < -size * 0.5 || Math.abs(base - word.base) > size * 0.3) finish();
        }
        if (!word) {
          word = { text: c, box, base, size, bold: face.bold, mono: face.mono };
          return;
        }
        word.text += c;
        word.box = [Math.min(word.box[0], box[0]), Math.min(word.box[1], box[1]), Math.max(word.box[2], box[2]), Math.max(word.box[3], box[3])];
        word.size = Math.max(word.size, size);
      },
      endLine() {
        finish();
      },
    });
  } finally {
    structured.destroy();
  }
  return words;
}

function coverage(images: LayoutBox[], width: number, height: number) {
  let covered = 0;
  for (const image of images) {
    const w = Math.min(width, image[2]) - Math.max(0, image[0]);
    const h = Math.min(height, image[3]) - Math.max(0, image[1]);
    if (w > 0 && h > 0) covered += w * h;
  }
  return Math.min(1, covered / Math.max(1, width * height));
}

function readPage(page: mupdf.PDFPage): LayoutPage {
  const bounds = page.getBounds();
  const width = bounds[2] - bounds[0];
  const height = bounds[3] - bounds[1];
  const { rules, images } = readRules(page, mupdf.Matrix.translate(-bounds[0], -bounds[1]));
  return { width, height, words: readWords(page, bounds[0], bounds[1]), rules, images: coverage(images, width, height) };
}

export function readLayout(data: Uint8Array, onProgress?: (value: number) => void) {
  return withDocument(data, undefined, (document) => {
    const total = document.countPages();
    const pages: LayoutPage[] = [];
    for (let index = 0; index < total; index += 1) {
      const page = document.loadPage(index);
      try {
        pages.push(readPage(page));
      } finally {
        page.destroy();
      }
      onProgress?.((index + 1) / total);
    }
    return pages;
  });
}
