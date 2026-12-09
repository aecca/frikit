import * as mupdf from "mupdf";
import { withDocument } from "./document";

export type Box = [number, number, number, number];

export type SourceSpan = {
  text: string;
  box: Box;
  baseline: number;
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
  mono: boolean;
  serif: boolean;
  color: number;
};

export type SourceLine = { box: Box; spans: SourceSpan[] };

export type SourceRule = { box: Box; color: number };

export type SourceFill = { box: Box; color: number };

export type SourcePicture = { box: Box; data: Uint8Array; type: "png" | "jpeg"; figure: boolean };

export type SourceLink = { box: Box; uri: string };

export type SourceDot = { box: Box; hollow: boolean; color: number };

export type SourcePage = {
  width: number;
  height: number;
  lines: SourceLine[];
  rules: SourceRule[];
  fills: SourceFill[];
  pictures: SourcePicture[];
  links: SourceLink[];
  needsOcr: boolean;
  glyphs: Box[];
  dots: SourceDot[];
  designed?: boolean;
};

export type SourceDocument = { title: string; pages: SourcePage[] };

type Shape = { box: Box; area: number };

const thin = 2.5;
const pictureDpi = 200;
const figureDpi = 220;
const largestPicture = 2400;
const backgroundDpi = 150;
const largestBackground = 2000;
const white = 0xffffff;

function toRgb(colorspace: mupdf.ColorSpace, color: number[]) {
  let rgb: number[];
  if (color.length === 1) rgb = [color[0], color[0], color[0]];
  else if (color.length === 4 || colorspace.isCMYK()) {
    const [c = 0, m = 0, y = 0, k = 0] = color;
    rgb = [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
  } else if (color.length >= 3) rgb = color.slice(0, 3);
  else rgb = [0, 0, 0];
  return rgb.reduce((value, channel) => (value << 8) | Math.round(Math.min(1, Math.max(0, channel)) * 255), 0);
}

function overWhite(color: number, opacity: number) {
  if (opacity >= 1) return color;
  return [16, 8, 0].reduce((value, shift) => (value << 8) | Math.round(255 - (255 - ((color >> shift) & 255)) * opacity), 0);
}

function luminance(color: number) {
  return (0.2126 * ((color >> 16) & 255) + 0.7152 * ((color >> 8) & 255) + 0.0722 * (color & 255)) / 255;
}

function spotKey(x: number, y: number) {
  return `${Math.round(x)}:${Math.round(y)}`;
}

function faintAt(faint: Set<string>, x: number, y: number) {
  if (faint.size === 0) return false;
  for (const dx of [-0.3, 0.3]) for (const dy of [-0.3, 0.3]) if (faint.has(spotKey(x + dx, y + dy))) return true;
  return false;
}

function transform(ctm: mupdf.Matrix, x: number, y: number): [number, number] {
  return [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
}

function area(box: Box) {
  return Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
}

function overlap(a: Box, b: Box) {
  return area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
}

function union(a: Box, b: Box): Box {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function grow(box: Box, by: number): Box {
  return [box[0] - by, box[1] - by, box[2] + by, box[3] + by];
}

type Subpath = { points: [number, number][]; curved: boolean; closed: boolean };

function subpaths(path: mupdf.Path, ctm: mupdf.Matrix) {
  const result: Subpath[] = [];
  let current: Subpath | undefined;
  path.walk({
    moveTo(x, y) {
      current = { points: [transform(ctm, x, y)], curved: false, closed: false };
      result.push(current);
    },
    lineTo(x, y) {
      current?.points.push(transform(ctm, x, y));
    },
    curveTo(x1, y1, x2, y2, x3, y3) {
      if (!current) return;
      current.curved = true;
      current.points.push(transform(ctm, x1, y1), transform(ctm, x2, y2), transform(ctm, x3, y3));
    },
    closePath() {
      if (current) current.closed = true;
    },
  });
  return result;
}

function boundsOf(points: [number, number][]): Box {
  let box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
  return box;
}

function axisRectangle(sub: Subpath): Box | null {
  if (sub.curved) return null;
  const points = sub.points.filter((point, index) => index === 0 || Math.hypot(point[0] - sub.points[index - 1][0], point[1] - sub.points[index - 1][1]) > 0.01);
  if (points.length > 1 && Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]) < 0.01) points.pop();
  if (points.length !== 4 || !(sub.closed || points.length === 4)) return null;
  for (let index = 0; index < 4; index += 1) {
    const [ax, ay] = points[index];
    const [bx, by] = points[(index + 1) % 4];
    if (Math.abs(ax - bx) > 0.05 && Math.abs(ay - by) > 0.05) return null;
  }
  return boundsOf(points);
}

function circular(parts: Subpath[]) {
  if (parts.length === 0 || parts.length > 2) return false;
  const centers = parts.map((sub) => {
    const box = boundsOf(sub.points);
    return { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, radius: (box[2] - box[0] + box[3] - box[1]) / 4, box };
  });
  return parts.every((sub, index) => {
    const { x, y, radius, box } = centers[index];
    if (!sub.curved || radius <= 0 || Math.abs((box[2] - box[0]) / (box[3] - box[1]) - 1) > 0.12) return false;
    if (Math.hypot(x - centers[0].x, y - centers[0].y) > radius * 0.2) return false;
    return sub.points.every(([px, py]) => Math.abs(Math.hypot(px - x, py - y) / radius - 1) <= 0.2);
  });
}

function intersect(a: Box, b: Box): Box | null {
  const box: Box = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return box[2] - box[0] > 0.01 && box[3] - box[1] > 0.01 ? box : null;
}

function pathBounds(path: mupdf.Path, ctm: mupdf.Matrix) {
  const points = subpaths(path, ctm).flatMap((sub) => sub.points);
  return points.length > 0 ? boundsOf(points) : null;
}

class PageReader {
  rules: SourceRule[] = [];
  fills: SourceFill[] = [];
  shapes: Shape[] = [];
  glyphs: Box[] = [];
  dots: SourceDot[] = [];
  invisible = 0;
  images: Box[] = [];
  backdrops: Box[] = [];
  faint = new Set<string>();
  masking = 0;
  private alphas: number[] = [];
  private clip: Box | null = null;
  private clips: (Box | null)[] = [];
  private masks: Box[] = [];

  constructor(readonly page: Box) {}

  pushClip(box: Box | null) {
    this.clips.push(this.clip);
    if (box) this.clip = this.clip ? (intersect(this.clip, box) ?? [box[0], box[1], box[0], box[1]]) : box;
  }

  popClip() {
    this.clip = this.clips.pop() ?? null;
  }

  beginGroup(alpha: number) {
    this.alphas.push(alpha);
  }

  endGroup() {
    this.alphas.pop();
  }

  opacity(alpha: number) {
    return this.alphas.reduce((value, item) => value * item, alpha);
  }

  fade(text: mupdf.Text, ctm: mupdf.Matrix) {
    text.walk({
      showGlyph: (_font, trm) => {
        const [x, y] = transform(ctm, trm[4], trm[5]);
        this.faint.add(spotKey(x, y));
      },
    });
  }

  shade(shade: mupdf.Shade, ctm: mupdf.Matrix) {
    const [x0, y0, x1, y1] = shade.getBounds();
    const found = intersect(boundsOf([transform(ctm, x0, y0), transform(ctm, x1, y0), transform(ctm, x0, y1), transform(ctm, x1, y1)]), this.page);
    const box = found ? this.visible(found) : null;
    if (box) this.backdrops.push(box);
  }

  wide(box: Box | null, color: number) {
    if (box && color !== white && luminance(color) < 0.97 && area(box) >= area(this.page) * 0.25) this.backdrops.push(box);
  }

  beginMask(box: Box) {
    this.masking += 1;
    this.masks.push(box);
  }

  endMask() {
    this.masking = Math.max(0, this.masking - 1);
    this.pushClip(this.masks.pop() ?? null);
  }

  visible(box: Box) {
    if (this.masking > 0) return null;
    return this.clip ? intersect(box, this.clip) : box;
  }

  image(box: Box) {
    const shown = this.visible(box);
    if (shown) this.images.push(shown);
  }

  rule(found: Box, color: number) {
    const box = this.visible(found);
    if (!box || (box[2] - box[0] < 1.5 && box[3] - box[1] < 1.5)) return;
    this.rules.push({ box, color });
  }

  fill(found: Box, color: number) {
    const box = this.visible(found);
    if (box) this.fills.push({ box, color });
  }

  dot(shape: Box, parts: Subpath[], color: number, stroke: number | null) {
    const box = stroke === null ? shape : grow(shape, stroke / 2);
    const height = box[3] - box[1];
    if (height < 1.5 || height > 9 || luminance(color) >= 0.8 || !circular(parts)) return;
    this.dots.push({ box, hollow: stroke !== null || parts.length === 2, color });
  }

  edge(a: [number, number], b: [number, number], width: number, color: number) {
    const half = Math.max(0.25, width / 2);
    if (Math.abs(a[1] - b[1]) < 0.3) this.rule([Math.min(a[0], b[0]), a[1] - half, Math.max(a[0], b[0]), a[1] + half], color);
    else if (Math.abs(a[0] - b[0]) < 0.3) this.rule([a[0] - half, Math.min(a[1], b[1]), a[0] + half, Math.max(a[1], b[1])], color);
    else return false;
    return true;
  }

  path(path: mupdf.Path, ctm: mupdf.Matrix, paint: number, alpha: number, stroke: number | null) {
    const shown = this.opacity(alpha);
    if (shown < 0.05) return;
    const color = overWhite(paint, shown);
    const parts = subpaths(path, ctm);
    let shape: Box | null = null;
    let freeform = false;
    for (const sub of parts) {
      const rectangle = axisRectangle(sub);
      if (rectangle && stroke !== null) {
        const [x0, y0, x1, y1] = rectangle;
        this.edge([x0, y0], [x1, y0], stroke, color);
        this.edge([x0, y1], [x1, y1], stroke, color);
        this.edge([x0, y0], [x0, y1], stroke, color);
        this.edge([x1, y0], [x1, y1], stroke, color);
        continue;
      }
      if (rectangle) {
        const width = rectangle[2] - rectangle[0];
        const height = rectangle[3] - rectangle[1];
        if (width < 2 && height < 2) continue;
        if (Math.min(width, height) <= thin && Math.max(width, height) > 3 * Math.min(width, height)) this.rule(rectangle, color);
        else if (color !== white && area(rectangle) < area(this.page) * 0.9) this.fill(rectangle, color);
        this.wide(this.visible(rectangle), color);
        continue;
      }
      if (stroke !== null && !sub.curved && sub.points.length >= 2) {
        let straight = true;
        for (let index = 1; index < sub.points.length; index += 1) {
          if (!this.edge(sub.points[index - 1], sub.points[index], stroke, color)) straight = false;
        }
        if (straight) continue;
      }
      const box = boundsOf(sub.points);
      shape = shape ? union(shape, box) : box;
      freeform = true;
    }
    if (shape) shape = this.visible(shape);
    if (!shape || !freeform) return;
    if (stroke === null) this.wide(shape, color);
    this.dot(shape, parts, color, stroke);
    const width = shape[2] - shape[0];
    const height = shape[3] - shape[1];
    if (stroke === null && luminance(color) >= 0.8 && color !== white) {
      if (width > 4 && height > 4) this.fills.push({ box: shape, color });
      return;
    }
    if (color === white && stroke === null) return;
    if (stroke === null && height >= 2 && height <= 40 && width <= Math.max(60, height * 3)) {
      this.glyphs.push(shape);
      return;
    }
    this.shapes.push({ box: shape, area: area(shape) });
  }
}

const largestMask = 24_000_000;

function maskBounds(mask: mupdf.Image, ctm: mupdf.Matrix): Box {
  const square = (x0: number, y0: number, x1: number, y1: number) => boundsOf([transform(ctm, x0, y0), transform(ctm, x1, y0), transform(ctm, x0, y1), transform(ctm, x1, y1)]);
  if (mask.getWidth() * mask.getHeight() > largestMask) return square(0, 0, 1, 1);
  const pixmap = mask.toPixmap();
  try {
    const width = pixmap.getWidth();
    const height = pixmap.getHeight();
    const stride = pixmap.getStride();
    const step = Math.max(1, Math.round(stride / Math.max(1, width)));
    const channel = pixmap.getAlpha() ? step - 1 : 0;
    const pixels = pixmap.getPixels();
    const shown = (row: number, x: number) => pixels[row + x * step + channel] > 24;
    let top = -1;
    let bottom = -1;
    let left = width;
    let right = -1;
    for (let y = 0; y < height; y += 1) {
      const row = y * stride;
      let first = 0;
      while (first < width && !shown(row, first)) first += 1;
      if (first === width) continue;
      let last = width - 1;
      while (last > first && !shown(row, last)) last -= 1;
      if (top < 0) top = y;
      bottom = y;
      left = Math.min(left, first);
      right = Math.max(right, last);
    }
    if (top < 0) return square(0, 0, 0, 0);
    return square(left / width, top / height, (right + 1) / width, (bottom + 1) / height);
  } finally {
    pixmap.destroy();
  }
}

function borrowed(shade: mupdf.Shade) {
  (mupdf.Shade as unknown as { _finalizer?: FinalizationRegistry<number> })._finalizer?.unregister(shade);
}

function forward(target: mupdf.Device, reader: PageReader) {
  return new mupdf.Device({
    fillPath(path, evenOdd, ctm, colorspace, color, alpha) {
      reader.path(path, ctm, toRgb(colorspace, color), alpha, null);
      target.fillPath(path, evenOdd, ctm, colorspace, color as mupdf.Color, alpha);
      path.destroy();
      colorspace.destroy();
    },
    strokePath(path, stroke, ctm, colorspace, color, alpha) {
      const scale = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) || 1;
      reader.path(path, ctm, toRgb(colorspace, color), alpha, stroke.getLineWidth() * scale);
      target.strokePath(path, stroke, ctm, colorspace, color as mupdf.Color, alpha);
      path.destroy();
      stroke.destroy();
      colorspace.destroy();
    },
    clipPath(path, evenOdd, ctm) {
      reader.pushClip(pathBounds(path, ctm));
      target.clipPath(path, evenOdd, ctm);
      path.destroy();
    },
    clipStrokePath(path, stroke, ctm) {
      const bounds = pathBounds(path, ctm);
      reader.pushClip(bounds ? grow(bounds, stroke.getLineWidth()) : null);
      target.clipStrokePath(path, stroke, ctm);
      path.destroy();
      stroke.destroy();
    },
    fillText(text, ctm, colorspace, color, alpha) {
      if (reader.opacity(alpha) < 0.5) {
        reader.fade(text, ctm);
        target.fillText(text, ctm, colorspace, color as mupdf.Color, alpha);
      }
      text.destroy();
      colorspace.destroy();
    },
    strokeText(text, stroke, _ctm, colorspace) {
      text.destroy();
      stroke.destroy();
      colorspace.destroy();
    },
    clipText(text, ctm) {
      reader.pushClip(null);
      target.clipText(text, ctm);
      text.destroy();
    },
    clipStrokeText(text, stroke, ctm) {
      reader.pushClip(null);
      target.clipStrokeText(text, stroke, ctm);
      text.destroy();
      stroke.destroy();
    },
    ignoreText(text) {
      text.walk({
        showGlyph() {
          reader.invisible += 1;
        },
      });
      text.destroy();
    },
    fillShade(shade, ctm, alpha) {
      reader.shade(shade, ctm);
      target.fillShade(shade, ctm, alpha);
      borrowed(shade);
    },
    fillImage(image, ctm, alpha) {
      const corners = [transform(ctm, 0, 0), transform(ctm, 1, 0), transform(ctm, 0, 1), transform(ctm, 1, 1)];
      reader.image(boundsOf(corners));
      target.fillImage(image, ctm, alpha);
    },
    fillImageMask(image, ctm, colorspace, color, alpha) {
      target.fillImageMask(image, ctm, colorspace, color as mupdf.Color, alpha);
      colorspace.destroy();
    },
    clipImageMask(image, ctm) {
      reader.pushClip(maskBounds(image, ctm));
      target.clipImageMask(image, ctm);
    },
    popClip() {
      reader.popClip();
      target.popClip();
    },
    beginMask(bbox, luminosity, colorspace, color) {
      reader.beginMask(bbox as Box);
      target.beginMask(bbox, luminosity, colorspace, color as mupdf.Color);
      colorspace.destroy();
    },
    endMask() {
      reader.endMask();
      target.endMask();
    },
    beginGroup(bbox, colorspace, isolated, knockout, blendmode, alpha) {
      reader.beginGroup(alpha);
      target.beginGroup(bbox, colorspace, isolated, knockout, blendmode, alpha);
      colorspace.destroy();
    },
    endGroup() {
      reader.endGroup();
      target.endGroup();
    },
    beginTile(area, view, xstep, ystep, ctm, id, docId) {
      return target.beginTile(area, view, xstep, ystep, ctm, id, docId);
    },
    endTile() {
      target.endTile();
    },
    beginLayer(name) {
      target.beginLayer(name);
    },
    endLayer() {
      target.endLayer();
    },
  });
}

function cleanFontName(name: string) {
  return name.replace(/^[A-Z]{6}\+/, "");
}

function readText(page: mupdf.PDFPage, faint: Set<string>, bounds: Box) {
  const shown = page.toDisplayList(true);
  const structured = shown.toStructuredText("preserve-images");
  const lines: SourceLine[] = [];
  let spans: SourceSpan[] = [];
  let span: SourceSpan | undefined;
  let lastRight = -Infinity;
  let gapLimit = 0;
  let chars = 0;
  const faces = new Map<number, { font: string; bold: boolean; italic: boolean; mono: boolean; serif: boolean }>();

  function finishLine() {
    if (span) spans.push(span);
    span = undefined;
    const kept = spans
      .map((item) => ({ ...item, text: item.text.replace(/\s+/g, " ") }))
      .filter((item, index, all) => item.text.trim() || (index > 0 && index < all.length - 1));
    while (kept.length > 0 && !kept[0].text.trim()) kept.shift();
    while (kept.length > 0 && !kept.at(-1)!.text.trim()) kept.pop();
    kept.forEach((item, index) => {
      if (item.box[0] <= item.box[2]) return;
      const before = kept[index - 1].box;
      const after = kept[index + 1].box;
      item.box = [before[2], Math.min(before[1], after[1]), Math.max(before[2], after[0]), Math.max(before[3], after[3])];
    });
    if (kept.length > 0) {
      kept[0].text = kept[0].text.trimStart();
      kept.at(-1)!.text = kept.at(-1)!.text.trimEnd();
      lines.push({ box: kept.map((item) => item.box).reduce(union), spans: kept });
    }
    spans = [];
    lastRight = -Infinity;
  }

  try {
    structured.walk({
      beginLine() {
        finishLine();
      },
      onChar(c, origin, font, size, quad, color) {
        if (faintAt(faint, origin[0] - bounds[0], origin[1] - bounds[1])) {
          font.destroy();
          return;
        }
        const box = boundsOf([
          [quad[0], quad[1]],
          [quad[2], quad[3]],
          [quad[4], quad[5]],
          [quad[6], quad[7]],
        ]);
        const blank = !c.trim();
        if (!blank) {
          chars += 1;
          if (lastRight > -Infinity && box[0] - lastRight > gapLimit) finishLine();
          lastRight = box[2];
          gapLimit = Math.max(size * 1.6, 6);
        }
        const pointer = font.pointer;
        let face = faces.get(pointer);
        if (!face) {
          const name = cleanFontName(font.getName());
          face = {
            font: name,
            bold: font.isBold() || /bold|black|heavy|semibold|demi/i.test(name),
            italic: font.isItalic() || /italic|oblique/i.test(name),
            mono: font.isMono() || /mono|courier|consol|menlo|code/i.test(name),
            serif: font.isSerif(),
          };
          faces.set(pointer, face);
        }
        font.destroy();
        const style = { ...face, size: Math.round(size * 10) / 10, color: toRgbArray(color) };
        if (
          span &&
          (blank ||
            (span.font === style.font &&
              Math.abs(span.size - style.size) < 0.25 &&
              span.color === style.color &&
              span.bold === style.bold &&
              span.italic === style.italic &&
              Math.abs(span.baseline - origin[1]) < size * 0.2))
        ) {
          span.text += c;
          if (!blank) span.box = union(span.box, box);
          return;
        }
        if (span) spans.push(span);
        span = { text: c, box: blank ? [Infinity, Infinity, -Infinity, -Infinity] : box, baseline: origin[1], ...style };
      },
      endLine() {
        finishLine();
      },
    });
  } finally {
    structured.destroy();
    shown.destroy();
  }
  return { lines, chars };
}

function toRgbArray(color: mupdf.Color) {
  const values = Array.from(color as ArrayLike<number>);
  if (values.length === 1) return toRgbNumber([values[0], values[0], values[0]]);
  if (values.length === 4) {
    const [c, m, y, k] = values;
    return toRgbNumber([(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]);
  }
  return toRgbNumber(values.slice(0, 3));
}

function toRgbNumber(values: number[]) {
  return values.reduce((value, channel) => (value << 8) | Math.round(Math.min(1, Math.max(0, channel)) * 255), 0);
}

function readLinks(page: mupdf.PDFPage) {
  const links: SourceLink[] = [];
  for (const link of page.getLinks()) {
    try {
      const uri = link.getURI();
      if (link.isExternal() && /^(https?:|mailto:|tel:)/i.test(uri)) links.push({ box: link.getBounds() as Box, uri });
    } finally {
      link.destroy();
    }
  }
  return links;
}

function cluster(boxes: Box[], gap: number) {
  const groups: Box[] = [];
  const pending = boxes.map((box) => grow(box, gap));
  while (pending.length > 0) {
    let current = pending.pop()!;
    let merged = true;
    while (merged) {
      merged = false;
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        if (overlap(current, pending[index]) > 0) {
          current = union(current, pending.splice(index, 1)[0]);
          merged = true;
        }
      }
    }
    groups.push(grow(current, -gap));
  }
  return groups;
}

type TextArea = { box: Box; chars: number };

function glyphRows(glyphs: Box[]): TextArea[] {
  const rows: TextArea[] = [];
  const sorted = [...glyphs].sort((a, b) => a[1] + a[3] - (b[1] + b[3]) || a[0] - b[0]);
  for (const glyph of sorted) {
    const height = glyph[3] - glyph[1];
    const row = rows.find((item) => {
      const shared = Math.min(item.box[3], glyph[3]) - Math.max(item.box[1], glyph[1]);
      const gap = Math.max(item.box[0] - glyph[2], glyph[0] - item.box[2]);
      return shared > Math.min(height, item.box[3] - item.box[1]) * 0.4 && gap < Math.max(height, 4) * 1.2;
    });
    if (row) {
      row.box = union(row.box, glyph);
      row.chars += 1;
    } else rows.push({ box: glyph, chars: 1 });
  }
  return rows;
}

function figureAreas(reader: PageReader, texts: TextArea[], pageArea: number) {
  const graphics = reader.shapes.filter((shape) => shape.area > 4).map((shape) => shape.box);
  for (const fill of reader.fills) {
    if (!texts.some((text) => overlap(text.box, fill.box) > area(text.box) * 0.5)) graphics.push(fill.box);
  }
  const figures: Box[] = [];
  for (const group of cluster(graphics, 8)) {
    const size = area(group);
    if (size < 1600 || size > pageArea * 0.85) continue;
    const members = graphics.filter((box) => overlap(box, group) > 0).length;
    if (members < 3) continue;
    const inside = texts.filter((text) => overlap(text.box, group) > area(text.box) * 0.6);
    const characters = inside.reduce((sum, text) => sum + text.chars, 0);
    if (characters > Math.max(160, size / 90)) continue;
    figures.push(inside.reduce((box, text) => union(box, text.box), group));
  }
  return figures;
}

function coverage(boxes: Box[], page: Box) {
  const steps = 48;
  let covered = 0;
  for (let row = 0; row < steps; row += 1) {
    const y = page[1] + ((row + 0.5) / steps) * (page[3] - page[1]);
    for (let column = 0; column < steps; column += 1) {
      const x = page[0] + ((column + 0.5) / steps) * (page[2] - page[0]);
      if (boxes.some((box) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3])) covered += 1;
    }
  }
  return covered / (steps * steps);
}

function designed(reader: PageReader, texts: TextArea[], page: Box) {
  const backdrop = [...reader.images, ...reader.backdrops];
  if (coverage(backdrop, page) < 0.5) return false;
  const total = texts.reduce((sum, text) => sum + text.chars, 0);
  const over = texts
    .filter((text) => {
      const x = (text.box[0] + text.box[2]) / 2;
      const y = (text.box[1] + text.box[3]) / 2;
      return backdrop.some((box) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
    })
    .reduce((sum, text) => sum + text.chars, 0);
  return over >= total * 0.3;
}

function crop(list: mupdf.DisplayList, box: Box, dpi: number, longest: number): { data: Uint8Array; type: "png" | "jpeg" } {
  const scale = Math.min(dpi / 72, longest / Math.max(1, box[2] - box[0], box[3] - box[1]));
  const bbox: Box = [Math.floor(box[0] * scale), Math.floor(box[1] * scale), Math.ceil(box[2] * scale), Math.ceil(box[3] * scale)];
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, bbox, false);
  try {
    pixmap.clear(255);
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixmap);
    try {
      list.run(device, mupdf.Matrix.scale(scale, scale));
      device.close();
    } finally {
      device.destroy();
    }
    const pixels = pixmap.getWidth() * pixmap.getHeight();
    if (pixels > 160_000 && colorful(pixmap)) return { data: pixmap.asJPEG(88).slice(), type: "jpeg" };
    return { data: pixmap.asPNG().slice(), type: "png" };
  } finally {
    pixmap.destroy();
  }
}

function colorful(pixmap: mupdf.Pixmap) {
  const pixels = pixmap.getPixels();
  const seen = new Set<number>();
  const step = Math.max(3, Math.floor(pixels.length / 3 / 4000) * 3);
  for (let index = 0; index + 2 < pixels.length; index += step) {
    seen.add(((pixels[index] >> 3) << 10) | ((pixels[index + 1] >> 3) << 5) | (pixels[index + 2] >> 3));
    if (seen.size > 600) return true;
  }
  return false;
}

function readPage(page: mupdf.PDFPage): SourcePage {
  const bounds = page.getBounds() as Box;
  const box: Box = [0, 0, bounds[2] - bounds[0], bounds[3] - bounds[1]];
  const reader = new PageReader(box);
  const list = new mupdf.DisplayList(box);
  const listDevice = new mupdf.DisplayListDevice(list);
  const device = forward(listDevice, reader);
  try {
    page.run(device, mupdf.Matrix.translate(-bounds[0], -bounds[1]));
    device.close();
    listDevice.close();
    const { lines: rawLines, chars } = readText(page, reader.faint, bounds);
    const lines = rawLines.map((line) => shift(line, bounds));
    const pageArea = area(box);
    const imageArea = reader.images.reduce((sum, image) => sum + overlap(image, box), 0);
    const needsOcr = (reader.glyphs.length >= 30 && reader.glyphs.length > chars * 0.5) || (chars + reader.invisible < 20 && imageArea > pageArea * 0.5);
    const layered = reader.invisible > 20 && reader.invisible >= chars * 0.5;
    const pictures: SourcePicture[] = [];
    const texts: TextArea[] = lines.map((line) => ({ box: line.box, chars: line.spans.reduce((sum, item) => sum + item.text.length, 0) }));
    const links = readLinks(page).map((link) => ({ ...link, box: offset(link.box, bounds) }));
    if (!needsOcr && !layered && designed(reader, texts, box)) {
      const backdrop: SourcePicture = { box, ...crop(list, box, backgroundDpi, largestBackground), figure: false };
      return { width: box[2], height: box[3], lines, rules: [], fills: [], pictures: [backdrop], links, needsOcr, glyphs: [], dots: [], designed: true };
    }
    const figures = figureAreas(reader, needsOcr ? [...texts, ...glyphRows(reader.glyphs)] : texts, pageArea);
    for (const figure of figures) pictures.push({ box: figure, ...crop(list, figure, figureDpi, largestPicture), figure: true });
    for (const image of cluster(reader.images.map((item) => clamp(item, box)).filter((item) => area(item) > 36), 0)) {
      if (layered && area(image) > pageArea * 0.5) continue;
      if (needsOcr && area(image) > pageArea * 0.5) continue;
      if (figures.some((figure) => overlap(figure, image) > area(image) * 0.5)) continue;
      pictures.push({ box: image, ...crop(list, image, pictureDpi, largestPicture), figure: false });
    }
    return {
      width: box[2],
      height: box[3],
      lines: lines.filter((line) => !figures.some((figure) => overlap(figure, line.box) > area(line.box) * 0.6)),
      rules: reader.rules,
      fills: reader.fills,
      pictures,
      links,
      needsOcr,
      glyphs: needsOcr ? reader.glyphs : [],
      dots: reader.dots,
    };
  } finally {
    device.destroy();
    listDevice.destroy();
    list.destroy();
  }
}

function clamp(box: Box, limit: Box): Box {
  return [Math.max(box[0], limit[0]), Math.max(box[1], limit[1]), Math.min(box[2], limit[2]), Math.min(box[3], limit[3])];
}

function offset(box: Box, bounds: Box): Box {
  return [box[0] - bounds[0], box[1] - bounds[1], box[2] - bounds[0], box[3] - bounds[1]];
}

function shift(line: SourceLine, bounds: Box): SourceLine {
  if (bounds[0] === 0 && bounds[1] === 0) return line;
  return {
    box: offset(line.box, bounds),
    spans: line.spans.map((item) => ({ ...item, box: offset(item.box, bounds), baseline: item.baseline - bounds[1] })),
  };
}

export function readWordSource(data: Uint8Array, onProgress?: (value: number) => void) {
  return withDocument(data, undefined, (document): SourceDocument => {
    const total = document.countPages();
    const pages: SourcePage[] = [];
    for (let index = 0; index < total; index += 1) {
      const page = document.loadPage(index);
      try {
        pages.push(readPage(page));
      } finally {
        page.destroy();
      }
      onProgress?.((index + 1) / total);
    }
    return { title: document.getMetaData(mupdf.Document.META_INFO_TITLE)?.trim() ?? "", pages };
  });
}

export function renderPageImage(data: Uint8Array, index: number, longest: number) {
  return withDocument(data, undefined, (document) => {
    const page = document.loadPage(index);
    try {
      const bounds = page.getBounds();
      const scale = longest / Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
      const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, false);
      try {
        return pixmap.asPNG().slice();
      } finally {
        pixmap.destroy();
      }
    } finally {
      page.destroy();
    }
  });
}
