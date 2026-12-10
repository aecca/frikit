import { lostCharacters, printableText } from "~/lib/pdf-text";
import { columnName, formatBookNumber } from "~/lib/xlsx";
import { type Cell, type Edge, type EdgeStyle, type Horizontal, lastColumn, lastRow, type Paper, type Picture, type Range, type Style, type StyledBook, type StyledSheet } from "./book";
import { type Face, faceOf, pdfCharset, textWidth } from "./fonts";

export type Orientation = "auto" | "portrait" | "landscape";

export type Fit = "width" | "page" | "actual";

export type Margins = "narrow" | "normal" | "wide";

export type Gridlines = "file" | "on" | "off";

export type Options = {
  sheets: readonly number[];
  paper: Paper;
  orientation: Orientation;
  fit: Fit;
  margins: Margins;
  gridlines: Gridlines;
  titles: boolean;
  headings: boolean;
  area: boolean;
  hidden: boolean;
  numbers: boolean;
};

export type Box = { x: number; y: number; width: number; height: number };

export type Mark =
  | { kind: "fill"; box: Box; color: string }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; width: number; color: string; dash: readonly number[] | null }
  | { kind: "text"; text: string; x: number; y: number; size: number; face: Face; color: string; width: number; stretch: number; angle: number; clip: Box | null }
  | { kind: "image"; image: number; box: Box; clip: Box };

export type Page = { width: number; height: number; sheet: number; marks: Mark[] };

export type Texts = { locale: string; booleans: { true: string; false: string }; page: (number: number, total: number) => string };

export type Layout = { count: number; page: (index: number) => Page; size: (index: number) => { width: number; height: number }; cells: number; formulas: number; lost: string[] };

export const papers: Record<Paper, readonly [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
  a3: [841.89, 1190.55],
};

const marginSizes: Record<Margins, { side: number; top: number; footer: number }> = {
  narrow: { side: 18, top: 54, footer: 21.6 },
  normal: { side: 50.4, top: 54, footer: 21.6 },
  wide: { side: 72, top: 72, footer: 36 },
};

const digitPixels = 7;
const padding = 1.5;
const leading = 1.25;
const indentStep = 7.5;
const minScale = 0.1;
const headHeight = 15;
const headSize = 9;
const ink = "#595959";
const headFill = "#f2f2f2";
const headLine = "#bfbfbf";
const gridColor = "#c8c8c8";
const sans: Face = { family: "sans", bold: false, italic: false };

const edgeSpecs: Record<EdgeStyle, { width: number; dash: readonly number[] | null; weight: number }> = {
  hair: { width: 0.3, dash: null, weight: 1 },
  dotted: { width: 0.6, dash: [0.6, 1.2], weight: 2 },
  dashDotDot: { width: 0.6, dash: [3, 1.2, 0.6, 1.2, 0.6, 1.2], weight: 3 },
  dashDot: { width: 0.6, dash: [3, 1.2, 0.6, 1.2], weight: 4 },
  dashed: { width: 0.6, dash: [3, 1.5], weight: 5 },
  thin: { width: 0.6, dash: null, weight: 6 },
  mediumDashDotDot: { width: 1.2, dash: [4.5, 1.5, 1.2, 1.5, 1.2, 1.5], weight: 7 },
  slantDashDot: { width: 1.2, dash: [4.5, 1.5, 1.2, 1.5], weight: 8 },
  mediumDashDot: { width: 1.2, dash: [4.5, 1.5, 1.2, 1.5], weight: 9 },
  mediumDashed: { width: 1.2, dash: [4.5, 2], weight: 10 },
  medium: { width: 1.2, dash: null, weight: 11 },
  thick: { width: 2, dash: null, weight: 12 },
  double: { width: 0.5, dash: null, weight: 13 },
};

const alignments: Record<Horizontal, "left" | "center" | "right" | null> = {
  general: null,
  left: "left",
  center: "center",
  right: "right",
  fill: "left",
  justify: "left",
  centerContinuous: "center",
  distributed: "center",
};

const namedColors: Record<string, string> = {
  black: "#000000",
  blue: "#0000ff",
  cyan: "#00ffff",
  green: "#00ff00",
  magenta: "#ff00ff",
  red: "#ff0000",
  white: "#ffffff",
  yellow: "#ffff00",
};

type Kind = "number" | "text" | "boolean" | "error";

type Display = { text: string; kind: Kind; color: string | null; value: number; lost: readonly string[] };

type Formatter = (cell: Cell) => Display | null;

function formatSections(format: string) {
  const sections: string[] = [];
  let current = "";
  let quoted = false;
  let bracket = false;
  for (let index = 0; index < format.length; index += 1) {
    const character = format[index];
    if (character === "\\" && !quoted) {
      current += character + (format[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (character === '"') quoted = !quoted;
    else if (!quoted && character === "[") bracket = true;
    else if (!quoted && character === "]") bracket = false;
    else if (!quoted && !bracket && character === ";") {
      sections.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  sections.push(current);
  return sections;
}

const sectionColors = new Map<string, readonly (string | null)[]>();

function sectionColor(format: string, value: number) {
  let colors = sectionColors.get(format);
  if (!colors) {
    colors = formatSections(format).map((section) => {
      const match = /\[(black|blue|cyan|green|magenta|red|white|yellow)\]/i.exec(section);
      return match ? namedColors[match[1].toLowerCase()] : null;
    });
    sectionColors.set(format, colors);
  }
  const index = colors.length >= 3 && value === 0 ? 2 : colors.length >= 2 && value < 0 ? 1 : 0;
  return colors[index] ?? null;
}

const formatters = new WeakMap<StyledBook, Map<string, Formatter>>();

function formatterFor(book: StyledBook, texts: Texts): Formatter {
  const key = `${texts.locale}|${texts.booleans.true}|${texts.booleans.false}`;
  let byKey = formatters.get(book);
  if (!byKey) {
    byKey = new Map();
    formatters.set(book, byKey);
  }
  const found = byKey.get(key);
  if (found) return found;
  const charset = pdfCharset();
  const cache = new WeakMap<Cell, Display | null>();
  const describe = (cell: Cell): Display | null => {
    const value = cell.value;
    if (!value || value.type === "formula") return null;
    const style = book.styles[cell.style] ?? book.styles[0];
    let raw: string;
    let kind: Kind = "text";
    let color: string | null = null;
    let number = 0;
    if (value.type === "number") {
      raw = formatBookNumber(value.value, style.format, texts.locale, book.date1904);
      kind = "number";
      color = sectionColor(style.format, value.value);
      number = value.value;
    } else if (value.type === "boolean") {
      raw = value.value ? texts.booleans.true : texts.booleans.false;
      kind = "boolean";
    } else if (value.type === "error") {
      raw = value.value;
      kind = "error";
    } else raw = value.value.replace(/\r\n?/g, "\n");
    if (raw === "") return null;
    if (/^[\x20-\x7e]*$/.test(raw)) return { text: raw, kind, color, value: number, lost: [] };
    const text = printableText(raw, charset);
    return { text, kind, color, value: number, lost: text === raw.normalize("NFC") ? [] : lostCharacters(raw, charset) };
  };
  const formatter: Formatter = (cell) => {
    const cached = cache.get(cell);
    if (cached !== undefined) return cached;
    const display = describe(cell);
    cache.set(cell, display);
    return display;
  };
  byKey.set(key, formatter);
  return formatter;
}

export function wrapLines(text: string, width: number, measure: (text: string) => number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    let used = 0;
    for (const word of paragraph.split(/(?<= )/)) {
      const own = measure(word.trimEnd());
      if (line !== "" && used + own > width + 0.01) {
        lines.push(line.trimEnd());
        line = "";
        used = 0;
      }
      if (own > width + 0.01) {
        for (const character of word) {
          const step = measure(character);
          if (line !== "" && used + step > width + 0.01 && character !== " ") {
            lines.push(line.trimEnd());
            line = "";
            used = 0;
          }
          line += character;
          used += step;
        }
        continue;
      }
      line += word;
      used += measure(word);
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function flows(shown: Display, style: Style) {
  return shown.kind === "text" && !style.wrap && !style.shrink && style.rotation === 0 && style.horizontal !== "fill" && style.horizontal !== "justify" && style.horizontal !== "distributed";
}

function widthPoints(width: number) {
  return Math.trunc(((256 * width + Math.trunc(128 / digitPixels)) / 256) * digitPixels) * 0.75;
}

type MergeIndex = { at: (row: number, column: number) => Range | undefined };

function indexMerges(sheet: StyledSheet): MergeIndex {
  const byRow = new Map<number, Range[]>();
  for (const merge of sheet.merges) {
    const bottom = Math.min(merge.bottom, merge.top + 100_000);
    for (let row = merge.top; row <= bottom; row += 1) {
      const list = byRow.get(row);
      if (list) list.push(merge);
      else byRow.set(row, [merge]);
    }
  }
  return { at: (row, column) => byRow.get(row)?.find((merge) => column >= merge.left && column <= merge.right) };
}

type Geometry = {
  columnWidth: (column: number) => number;
  rowHeight: (row: number) => number;
  columnStart: (column: number) => number;
  rowStart: (row: number) => number;
  columnStyle: (column: number) => number | null;
};

function hasVisibleStyle(style: Style | undefined) {
  return Boolean(style && (style.fill || style.left || style.right || style.top || style.bottom || style.up || style.down));
}

function defaultColumnWidth(sheet: StyledSheet) {
  return sheet.defaultWidth !== null ? widthPoints(sheet.defaultWidth) : Math.ceil((sheet.baseWidth * digitPixels + 5) / 8) * 8 * 0.75;
}

function walk(start: number, distance: number, size: (index: number) => number, limit: number) {
  let index = start;
  let rest = distance;
  while (index < limit && rest > size(index) + 0.01) {
    rest -= size(index);
    index += 1;
  }
  return index;
}

function pictureCells(picture: Picture, sheet: StyledSheet): Range {
  const fallback = defaultColumnWidth(sheet);
  const columnSize = (column: number) => {
    const span = sheet.columns.find((item) => column >= item.first && column <= item.last);
    return span?.width ? widthPoints(span.width) : fallback;
  };
  const rowSize = (row: number) => sheet.rows.get(row)?.height ?? sheet.defaultHeight;
  const anchor = picture.anchor;
  if (anchor.kind === "cells") {
    return {
      top: anchor.from.row,
      left: anchor.from.column,
      bottom: Math.max(anchor.from.row, anchor.to.rowOffset > 0 ? anchor.to.row : anchor.to.row - 1),
      right: Math.max(anchor.from.column, anchor.to.columnOffset > 0 ? anchor.to.column : anchor.to.column - 1),
    };
  }
  if (anchor.kind === "cell") {
    return {
      top: anchor.from.row,
      left: anchor.from.column,
      bottom: walk(anchor.from.row, anchor.from.rowOffset + anchor.height, rowSize, lastRow),
      right: walk(anchor.from.column, anchor.from.columnOffset + anchor.width, columnSize, lastColumn),
    };
  }
  return {
    top: walk(0, anchor.y, rowSize, lastRow),
    left: walk(0, anchor.x, columnSize, lastColumn),
    bottom: walk(0, anchor.y + anchor.height, rowSize, lastRow),
    right: walk(0, anchor.x + anchor.width, columnSize, lastColumn),
  };
}

function contentExtent(book: StyledBook, sheet: StyledSheet): Range | null {
  let top = Number.POSITIVE_INFINITY;
  let left = Number.POSITIVE_INFINITY;
  let bottom = -1;
  let right = -1;
  const extend = (row: number, column: number) => {
    top = Math.min(top, row);
    left = Math.min(left, column);
    bottom = Math.max(bottom, row);
    right = Math.max(right, column);
  };
  for (const [row, line] of sheet.cells) {
    for (const [column, cell] of line) {
      if (cell.value !== null || hasVisibleStyle(book.styles[cell.style])) extend(row, column);
    }
  }
  for (const merge of sheet.merges) {
    const anchor = sheet.cells.get(merge.top)?.get(merge.left);
    if (anchor && (anchor.value !== null || hasVisibleStyle(book.styles[anchor.style]))) {
      extend(merge.top, merge.left);
      extend(merge.bottom, merge.right);
    }
  }
  for (const picture of sheet.pictures) {
    const cells = pictureCells(picture, sheet);
    extend(cells.top, cells.left);
    extend(cells.bottom, Math.min(cells.right, lastColumn));
  }
  return bottom < 0 ? null : { top, left, bottom, right };
}

function buildGeometry(book: StyledBook, sheet: StyledSheet, merges: MergeIndex, display: Formatter, includeHidden: boolean, rowCount: number): Geometry {
  const fallback = defaultColumnWidth(sheet);
  const columnCount = lastColumn + 1;
  const widths = new Float64Array(columnCount).fill(fallback);
  const columnStyles = new Int32Array(columnCount).fill(-1);
  const hiddenColumns = new Uint8Array(columnCount);
  for (const span of sheet.columns) {
    for (let column = span.first; column <= span.last; column += 1) {
      if (span.width !== null) widths[column] = span.width > 0 ? widthPoints(span.width) : 0;
      if (span.style !== null) columnStyles[column] = span.style;
      if (span.hidden) hiddenColumns[column] = 1;
    }
  }
  for (let column = 0; column < columnCount; column += 1) {
    if (hiddenColumns[column] || widths[column] === 0) widths[column] = includeHidden ? widths[column] || fallback : 0;
  }
  const columnStarts = new Float64Array(columnCount + 1);
  for (let column = 0; column < columnCount; column += 1) columnStarts[column + 1] = columnStarts[column] + widths[column];
  const baseSize = book.styles[0]?.font.size ?? 11;
  const autofit = (row: number) => {
    let height = sheet.defaultHeight;
    const line = sheet.cells.get(row);
    if (!line) return height;
    for (const [column, cell] of line) {
      const shown = display(cell);
      if (!shown || merges.at(row, column)) continue;
      const style = book.styles[cell.style] ?? book.styles[0];
      const size = style.font.size;
      const { face, stretch } = faceOf(style.font);
      const measure = (text: string) => textWidth(text, face, size) * stretch;
      let needed = 0;
      if (style.rotation === 255) needed = shown.text.length * size * leading;
      else if (style.rotation > 0 && style.rotation <= 180) {
        const angle = ((style.rotation <= 90 ? style.rotation : style.rotation - 90) * Math.PI) / 180;
        needed = Math.abs(measure(shown.text) * Math.sin(angle)) + size * Math.abs(Math.cos(angle)) + 2 * padding;
      } else if (shown.kind === "text" && (style.wrap || style.horizontal === "justify" || style.horizontal === "distributed")) {
        const room = widths[column] - 2 * padding - style.indent * indentStep;
        if (room <= 0) continue;
        const lines = wrapLines(shown.text, room, measure).length;
        if (lines <= 1 && size <= baseSize + 0.01) continue;
        needed = lines * size * leading;
      } else if (size > baseSize + 0.01) needed = size * leading;
      if (needed > 0) height = Math.max(height, Math.ceil((needed + 1.5) / 0.75) * 0.75);
    }
    return height;
  };
  const heights = new Float64Array(rowCount);
  for (let row = 0; row < rowCount; row += 1) {
    const info = sheet.rows.get(row);
    const hidden = info ? info.hidden || info.height === 0 : sheet.zeroHeight;
    if (hidden && !includeHidden) continue;
    heights[row] = info?.height ? info.height : autofit(row);
  }
  const rowStarts = new Float64Array(rowCount + 1);
  for (let row = 0; row < rowCount; row += 1) rowStarts[row + 1] = rowStarts[row] + heights[row];
  const spare = sheet.zeroHeight && !includeHidden ? 0 : sheet.defaultHeight;
  return {
    columnWidth: (column) => widths[column] ?? fallback,
    columnStart: (column) => (column <= columnCount ? columnStarts[Math.max(0, column)] : columnStarts[columnCount] + (column - columnCount) * fallback),
    rowHeight: (row) => (row < rowCount ? heights[row] : spare),
    rowStart: (row) => (row <= rowCount ? rowStarts[Math.max(0, row)] : rowStarts[rowCount] + (row - rowCount) * spare),
    columnStyle: (column) => (columnStyles[column] >= 0 ? columnStyles[column] : null),
  };
}

type Segment = { indexes: number[]; offset: number; size: number };

type Context = {
  book: StyledBook;
  index: number;
  sheet: StyledSheet;
  geometry: Geometry;
  merges: MergeIndex;
  gridlines: boolean;
  styleAt: (row: number, column: number, cell: Cell | undefined) => Style;
};

type Plan = {
  context: Context;
  width: number;
  height: number;
  originX: number;
  originY: number;
  scale: number;
  head: { width: number; height: number };
  rows: Segment[];
  columns: Segment[];
};

function visibleIn(first: number, last: number, size: (index: number) => number) {
  const list: number[] = [];
  for (let index = first; index <= last; index += 1) if (size(index) > 0) list.push(index);
  return list;
}

function total(list: readonly number[], size: (index: number) => number) {
  let sum = 0;
  for (const index of list) sum += size(index);
  return sum;
}

function splitBand(indexes: readonly number[], size: (index: number) => number, room: number, breaks: ReadonlySet<number>) {
  const bands: number[][] = [];
  let band: number[] = [];
  let used = 0;
  for (const index of indexes) {
    const own = size(index);
    if (band.length > 0 && (used + own > room + 0.01 || breaks.has(index))) {
      bands.push(band);
      band = [];
      used = 0;
    }
    band.push(index);
    used += own;
  }
  if (band.length > 0) bands.push(band);
  return bands;
}

function titleIndexes(titles: [number, number] | null, start: number, size: (index: number) => number) {
  if (!titles || titles[0] > start) return [];
  return visibleIn(titles[0], titles[1], size);
}

function headWidth(lastRowNumber: number) {
  return String(lastRowNumber).length * textWidth("0", sans, headSize) + 8;
}

function planArea(context: Context, range: Range, options: Options): Plan[] {
  const { sheet, geometry } = context;
  const margins = marginSizes[options.margins];
  const columns = visibleIn(range.left, range.right, geometry.columnWidth);
  const rows = visibleIn(range.top, range.bottom, geometry.rowHeight);
  if (columns.length === 0 || rows.length === 0) return [];
  let titleRows = options.titles ? titleIndexes(sheet.titleRows, range.top, geometry.rowHeight) : [];
  let titleColumns = options.titles ? titleIndexes(sheet.titleColumns, range.left, geometry.columnWidth) : [];
  let bodyRows = titleRows.length > 0 ? rows.filter((row) => row > titleRows[titleRows.length - 1]) : rows;
  let bodyColumns = titleColumns.length > 0 ? columns.filter((column) => column > titleColumns[titleColumns.length - 1]) : columns;
  if (bodyRows.length === 0) {
    titleRows = [];
    bodyRows = rows;
  }
  if (bodyColumns.length === 0) {
    titleColumns = [];
    bodyColumns = columns;
  }
  const head = options.headings ? { width: headWidth(rows[rows.length - 1] + 1), height: headHeight } : { width: 0, height: 0 };
  const contentWidth = head.width + total(titleColumns, geometry.columnWidth) + total(bodyColumns, geometry.columnWidth);
  const contentHeight = head.height + total(titleRows, geometry.rowHeight) + total(bodyRows, geometry.rowHeight);
  const paper = papers[options.paper];
  const roomOf = (landscape: boolean) => {
    const [width, height] = landscape ? [paper[1], paper[0]] : [paper[0], paper[1]];
    return { width, height, across: width - 2 * margins.side, down: height - 2 * margins.top };
  };
  const scaleOf = (landscape: boolean) => {
    const room = roomOf(landscape);
    if (options.fit === "actual") return 1;
    const across = room.across / contentWidth;
    return Math.max(minScale, Math.min(1, options.fit === "width" ? across : Math.min(across, room.down / contentHeight)));
  };
  const wide = options.fit === "page" ? scaleOf(true) > scaleOf(false) * 1.02 : contentWidth > roomOf(false).across + 0.5;
  const landscape = options.orientation === "landscape" || (options.orientation === "auto" && (sheet.setup.landscape || wide));
  const room = roomOf(landscape);
  const scale = scaleOf(landscape);
  const across = room.across / scale - head.width;
  const down = room.down / scale - head.height;
  let titleWidth = total(titleColumns, geometry.columnWidth);
  let titleHeight = total(titleRows, geometry.rowHeight);
  if (titleHeight > down / 2) {
    titleRows = [];
    titleHeight = 0;
    bodyRows = rows;
  }
  if (titleWidth > across / 2) {
    titleColumns = [];
    titleWidth = 0;
    bodyColumns = columns;
  }
  const rowBands = splitBand(bodyRows, geometry.rowHeight, down - titleHeight, options.fit === "page" ? new Set() : new Set(sheet.rowBreaks));
  const columnBands = splitBand(bodyColumns, geometry.columnWidth, across - titleWidth, options.fit === "actual" ? new Set(sheet.columnBreaks) : new Set());
  const order = sheet.setup.acrossFirst
    ? rowBands.flatMap((rowBand) => columnBands.map((columnBand) => [rowBand, columnBand] as const))
    : columnBands.flatMap((columnBand) => rowBands.map((rowBand) => [rowBand, columnBand] as const));
  return order.map(([rowBand, columnBand]) => {
    const bandHeight = total(rowBand, geometry.rowHeight);
    const bandWidth = total(columnBand, geometry.columnWidth);
    const blockWidth = (head.width + titleWidth + bandWidth) * scale;
    const blockHeight = (head.height + titleHeight + bandHeight) * scale;
    return {
      context,
      width: room.width,
      height: room.height,
      originX: margins.side + (sheet.setup.centerX ? Math.max(0, (room.across - blockWidth) / 2) : 0),
      originY: margins.top + (sheet.setup.centerY ? Math.max(0, (room.down - blockHeight) / 2) : 0),
      scale,
      head,
      rows: [...(titleRows.length > 0 ? [{ indexes: titleRows, offset: 0, size: titleHeight }] : []), { indexes: rowBand, offset: titleHeight, size: bandHeight }],
      columns: [
        ...(titleColumns.length > 0 ? [{ indexes: titleColumns, offset: 0, size: titleWidth }] : []),
        { indexes: columnBand, offset: titleWidth, size: bandWidth },
      ],
    };
  });
}

function intersect(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}

function contains(outer: Box, inner: Box) {
  return inner.x >= outer.x - 0.01 && inner.y >= outer.y - 0.01 && inner.x + inner.width <= outer.x + outer.width + 0.01 && inner.y + inner.height <= outer.y + outer.height + 0.01;
}

function heavier(first: Edge | null, second: Edge | null) {
  if (!first) return second;
  if (!second) return first;
  return edgeSpecs[second.style].weight > edgeSpecs[first.style].weight ? second : first;
}

function sameEdge(first: Edge | null, second: Edge | null) {
  return first === second || (first !== null && second !== null && first.style === second.style && first.color === second.color);
}

type Local = { x: number; y: number; width: number; height: number };

function renderPage(plan: Plan, number: number, count: number, options: Options, texts: Texts, display: Formatter): Page {
  const { context, scale } = plan;
  const { sheet, geometry, merges, book } = context;
  const fills: Mark[] = [];
  const lines: Mark[] = [];
  const words: Mark[] = [];
  const pictures: Mark[] = [];
  const pageX = (x: number) => plan.originX + scale * (plan.head.width + x);
  const pageY = (y: number) => plan.originY + scale * (plan.head.height + y);
  const toBox = (local: Local): Box => ({ x: pageX(local.x), y: pageY(local.y), width: local.width * scale, height: local.height * scale });
  const thin = (width: number) => Math.max(0.25, width * scale);

  const line = (x1: number, y1: number, x2: number, y2: number, width: number, color: string, dash: readonly number[] | null) => {
    lines.push({ kind: "line", x1: pageX(x1), y1: pageY(y1), x2: pageX(x2), y2: pageY(y2), width: thin(width), color, dash: dash ? dash.map((part) => part * scale) : null });
  };

  const edge = (found: Edge, x1: number, y1: number, x2: number, y2: number) => {
    const spec = edgeSpecs[found.style];
    const shift = 0.75;
    if (found.style === "double" && y1 === y2) {
      line(x1, y1 - shift, x2, y2 - shift, spec.width, found.color, null);
      line(x1, y1 + shift, x2, y2 + shift, spec.width, found.color, null);
    } else if (found.style === "double" && x1 === x2) {
      line(x1 - shift, y1, x2 - shift, y2, spec.width, found.color, null);
      line(x1 + shift, y1, x2 + shift, y2, spec.width, found.color, null);
    } else line(x1, y1, x2, y2, spec.width, found.color, spec.dash);
  };

  const text = (shown: Display, style: Style, rect: Local, clipTo: Box, span: Local | null) => {
    const { face, stretch: fontStretch } = faceOf(style.font);
    let size = style.font.size;
    const color = shown.color ?? style.font.color;
    const measure = (value: string, at = size) => textWidth(value, face, at) * fontStretch;
    const horizontal = alignments[style.horizontal] ?? (shown.kind === "number" ? "right" : shown.kind === "text" ? "left" : "center");
    const indent = horizontal === "left" || horizontal === "right" ? style.indent * indentStep : 0;
    const room = Math.max(0, rect.width - 2 * padding - indent);
    const emit = (value: string, x: number, baseline: number, at: number, stretch: number, angle: number, bounds: Local) => {
      if (value === "") return;
      const width = measure(value, at) * (stretch / fontStretch);
      const drawn: Box = toBox({ x, y: baseline - at * 0.92, width, height: at * 1.14 });
      const allowed = intersect(toBox(bounds), clipTo);
      if (!allowed) return;
      const clip = angle === 0 && contains(allowed, drawn) ? null : allowed;
      words.push({ kind: "text", text: value, x: pageX(x), y: pageY(baseline), size: at * scale, face, color, width: width * scale, stretch, angle, clip });
      if (angle !== 0) return;
      const decorate = (offset: number) => {
        const left = Math.max(drawn.x, clip ? clip.x : drawn.x);
        const right = Math.min(drawn.x + drawn.width, clip ? clip.x + clip.width : drawn.x + drawn.width);
        if (right > left) lines.push({ kind: "line", x1: left, y1: pageY(baseline + offset), x2: right, y2: pageY(baseline + offset), width: Math.max(0.25, at * 0.06 * scale), color, dash: null });
      };
      if (style.font.underline === "single") decorate(at * 0.12);
      if (style.font.underline === "double") {
        decorate(at * 0.1);
        decorate(at * 0.24);
      }
      if (style.font.strike) decorate(-at * 0.28);
    };
    const verticalTop = (blockHeight: number) =>
      style.vertical === "top" ? rect.y + 1 : style.vertical === "center" || style.vertical === "justify" || style.vertical === "distributed" ? rect.y + (rect.height - blockHeight) / 2 : rect.y + rect.height - 1 - blockHeight;

    if (style.rotation > 0 && style.rotation <= 180) {
      const degrees = style.rotation <= 90 ? style.rotation : 90 - style.rotation;
      const radians = (degrees * Math.PI) / 180;
      const value = shown.text.replace(/\n/g, " ");
      const width = measure(value);
      const boxWidth = Math.abs(width * Math.cos(radians)) + Math.abs(size * Math.sin(radians));
      const boxHeight = Math.abs(width * Math.sin(radians)) + Math.abs(size * Math.cos(radians));
      const centerX = horizontal === "left" ? rect.x + padding + boxWidth / 2 : horizontal === "right" ? rect.x + rect.width - padding - boxWidth / 2 : rect.x + rect.width / 2;
      const centerY = verticalTop(boxHeight) + boxHeight / 2;
      const along = { x: Math.cos(radians), y: -Math.sin(radians) };
      const up = { x: -Math.sin(radians), y: -Math.cos(radians) };
      const x = centerX - (width / 2) * along.x - size * 0.35 * up.x;
      const baseline = centerY - (width / 2) * along.y - size * 0.35 * up.y;
      emit(value, x, baseline, size, fontStretch, degrees, rect);
      return;
    }

    let rows: string[];
    let stretch = fontStretch;
    if (style.rotation === 255) rows = [...shown.text.replace(/\n/g, "")];
    else if (shown.kind === "text" && (style.wrap || style.horizontal === "justify" || style.horizontal === "distributed")) rows = wrapLines(shown.text, room, (value) => measure(value));
    else rows = [shown.text.replace(/\n/g, " ")];

    if (rows.length === 1 && style.rotation !== 255) {
      let value = rows[0];
      let width = measure(value);
      if (style.horizontal === "fill" && width > 0) {
        value = value.repeat(Math.max(1, Math.floor(room / width)));
        width = measure(value);
      } else if (style.shrink && width > room && room > 0) {
        size = Math.max(1, (size * room) / width);
        width = measure(value);
      } else if (shown.kind === "number" && width > room) {
        if (width * 0.7 <= room) {
          stretch = fontStretch * (room / width);
          width = room;
        } else {
          const shorter = style.format.trim().toLowerCase() === "general" ? shortGeneral(shown.value, room, measure, texts.locale) : null;
          value = shorter ?? "#".repeat(Math.max(1, Math.floor(room / Math.max(0.1, measure("#")))));
          width = measure(value);
        }
      }
      const baseline = verticalTop(size * leading) + size;
      const x = horizontal === "left" ? rect.x + padding + indent : horizontal === "right" ? rect.x + rect.width - padding - indent - width : rect.x + (rect.width - width) / 2;
      emit(value, x, baseline, size, stretch, 0, span ?? rect);
      return;
    }

    const blockHeight = rows.length * size * leading;
    const top = verticalTop(blockHeight);
    rows.forEach((value, index) => {
      const width = measure(value);
      const baseline = top + index * size * leading + size;
      const x = horizontal === "left" ? rect.x + padding + indent : horizontal === "right" ? rect.x + rect.width - padding - indent - width : rect.x + (rect.width - width) / 2;
      emit(value, x, baseline, size, fontStretch, 0, rect);
    });
  };

  for (const rowSegment of plan.rows) {
    for (const columnSegment of plan.columns) {
      const firstRow = rowSegment.indexes[0];
      const firstColumn = columnSegment.indexes[0];
      const localX = (column: number) => columnSegment.offset + geometry.columnStart(column) - geometry.columnStart(firstColumn);
      const localY = (row: number) => rowSegment.offset + geometry.rowStart(row) - geometry.rowStart(firstRow);
      const blockBox = toBox({ x: columnSegment.offset, y: rowSegment.offset, width: columnSegment.size, height: rowSegment.size });
      const rowIndexes = rowSegment.indexes;
      const columnIndexes = columnSegment.indexes;
      const cells: (Cell | undefined)[][] = [];
      const styles: Style[][] = [];
      const mergeGrid: (Range | undefined)[][] = [];
      const blockMerges = new Set<Range>();
      for (const row of rowIndexes) {
        const line = sheet.cells.get(row);
        const cellRow: (Cell | undefined)[] = [];
        const styleRow: Style[] = [];
        const mergeRow: (Range | undefined)[] = [];
        for (const column of columnIndexes) {
          const cell = line?.get(column);
          cellRow.push(cell);
          styleRow.push(context.styleAt(row, column, cell));
          const merge = merges.at(row, column);
          mergeRow.push(merge);
          if (merge) blockMerges.add(merge);
        }
        cells.push(cellRow);
        styles.push(styleRow);
        mergeGrid.push(mergeRow);
      }
      const mergeBox = (merge: Range): Local => {
        const x = localX(merge.left);
        const y = localY(merge.top);
        return { x, y, width: localX(merge.right + 1) - x, height: localY(merge.bottom + 1) - y };
      };
      const anchorStyle = (merge: Range) => context.styleAt(merge.top, merge.left, sheet.cells.get(merge.top)?.get(merge.left));
      const filledAt = (i: number, j: number) => {
        const merge = mergeGrid[i][j];
        return (merge ? anchorStyle(merge) : styles[i][j]).fill !== null;
      };

      let open = new Map<string, { box: Local; color: string }>();
      const flush = () => {
        for (const run of open.values()) fills.push({ kind: "fill", box: toBox(run.box), color: run.color });
      };
      rowIndexes.forEach((row, i) => {
        const y = localY(row);
        const height = geometry.rowHeight(row);
        const next = new Map<string, { box: Local; color: string }>();
        let run: { start: number; end: number; color: string } | null = null;
        const close = () => {
          if (!run) return;
          const key = `${run.start.toFixed(2)}:${run.end.toFixed(2)}:${run.color}`;
          const above = open.get(key);
          if (above && Math.abs(above.box.y + above.box.height - y) < 0.01) {
            above.box.height += height;
            open.delete(key);
            next.set(key, above);
          } else next.set(key, { box: { x: run.start, y, width: run.end - run.start, height }, color: run.color });
          run = null;
        };
        columnIndexes.forEach((column, j) => {
          const color = mergeGrid[i][j] ? null : styles[i][j].fill;
          const x = localX(column);
          const width = geometry.columnWidth(column);
          if (color && run && run.color === color && Math.abs(run.end - x) < 0.01) run.end = x + width;
          else {
            close();
            if (color) run = { start: x, end: x + width, color };
          }
        });
        close();
        flush();
        open = next;
      });
      flush();
      for (const merge of blockMerges) {
        const color = anchorStyle(merge).fill;
        const area = color ? intersect(toBox(mergeBox(merge)), blockBox) : null;
        if (color && area) fills.push({ kind: "fill", box: area, color });
      }

      const rowCount = rowIndexes.length;
      const columnCount = columnIndexes.length;
      const rowTop = (i: number) => (i < rowCount ? localY(rowIndexes[i]) : localY(rowIndexes[rowCount - 1]) + geometry.rowHeight(rowIndexes[rowCount - 1]));
      const columnLeft = (j: number) => (j < columnCount ? localX(columnIndexes[j]) : localX(columnIndexes[columnCount - 1]) + geometry.columnWidth(columnIndexes[columnCount - 1]));

      const emptyAt = (i: number, j: number) => !mergeGrid[i][j] && !cells[i][j]?.value;
      const spans = new Map<number, { rectLast: number; first: number; last: number }>();
      const covered = new Set<number>();
      for (let i = 0; i < rowCount; i += 1) {
        for (let j = 0; j < columnCount; j += 1) {
          const cell = cells[i][j];
          if (mergeGrid[i][j] || !cell?.value) continue;
          const shown = display(cell);
          if (!shown) continue;
          const style = styles[i][j];
          let rectLast = j;
          if (style.horizontal === "centerContinuous") {
            while (rectLast + 1 < columnCount && emptyAt(i, rectLast + 1) && styles[i][rectLast + 1].horizontal === "centerContinuous") rectLast += 1;
          }
          let first = j;
          let last = rectLast;
          if (flows(shown, style)) {
            const { face, stretch } = faceOf(style.font);
            const needed = textWidth(shown.text.replace(/\n/g, " "), face, style.font.size) * stretch + 2 * padding + style.indent * indentStep;
            const left = columnLeft(j);
            const right = columnLeft(rectLast + 1);
            const align = alignments[style.horizontal] ?? "left";
            if (needed > right - left) {
              if (align === "left") while (columnLeft(last + 1) - left < needed && last + 1 < columnCount && emptyAt(i, last + 1)) last += 1;
              else if (align === "right") while (right - columnLeft(first) < needed && first > 0 && emptyAt(i, first - 1)) first -= 1;
              else {
                const middle = (left + right) / 2;
                while (columnLeft(last + 1) < middle + needed / 2 && last + 1 < columnCount && emptyAt(i, last + 1)) last += 1;
                while (columnLeft(first) > middle - needed / 2 && first > 0 && emptyAt(i, first - 1)) first -= 1;
              }
            }
          }
          if (first === j && last === j) continue;
          spans.set(i * columnCount + j, { rectLast, first, last });
          for (let k = first + 1; k <= last; k += 1) covered.add(i * (columnCount + 1) + k);
        }
      }

      if (context.gridlines) {
        for (let i = 0; i <= rowCount; i += 1) {
          let start: number | null = null;
          let end = 0;
          for (let j = 0; j < columnCount; j += 1) {
            const inside = i > 0 && i < rowCount && mergeGrid[i - 1][j] !== undefined && mergeGrid[i - 1][j] === mergeGrid[i][j];
            const show = !inside && !((i > 0 ? filledAt(i - 1, j) : true) && (i < rowCount ? filledAt(i, j) : true));
            if (show) {
              if (start === null) start = columnLeft(j);
              end = columnLeft(j + 1);
            } else if (start !== null) {
              line(start, rowTop(i), end, rowTop(i), 0.5, gridColor, null);
              start = null;
            }
          }
          if (start !== null) line(start, rowTop(i), end, rowTop(i), 0.5, gridColor, null);
        }
        for (let j = 0; j <= columnCount; j += 1) {
          let start: number | null = null;
          let end = 0;
          for (let i = 0; i < rowCount; i += 1) {
            const inside = (j > 0 && j < columnCount && mergeGrid[i][j - 1] !== undefined && mergeGrid[i][j - 1] === mergeGrid[i][j]) || covered.has(i * (columnCount + 1) + j);
            const show = !inside && !((j > 0 ? filledAt(i, j - 1) : true) && (j < columnCount ? filledAt(i, j) : true));
            if (show) {
              if (start === null) start = rowTop(i);
              end = rowTop(i + 1);
            } else if (start !== null) {
              line(columnLeft(j), start, columnLeft(j), end, 0.5, gridColor, null);
              start = null;
            }
          }
          if (start !== null) line(columnLeft(j), start, columnLeft(j), end, 0.5, gridColor, null);
        }
      }

      for (let i = 0; i <= rowCount; i += 1) {
        let current: Edge | null = null;
        let start = 0;
        let end = 0;
        for (let j = 0; j <= columnCount; j += 1) {
          let found: Edge | null = null;
          if (j < columnCount) {
            const inside = i > 0 && i < rowCount && mergeGrid[i - 1][j] !== undefined && mergeGrid[i - 1][j] === mergeGrid[i][j];
            found = inside ? null : heavier(i > 0 ? styles[i - 1][j].bottom : null, i < rowCount ? styles[i][j].top : null);
          }
          if (current && sameEdge(current, found)) {
            end = columnLeft(j + 1);
            continue;
          }
          if (current) edge(current, start, rowTop(i), end, rowTop(i));
          current = found;
          start = columnLeft(j);
          end = columnLeft(j + 1);
        }
      }
      for (let j = 0; j <= columnCount; j += 1) {
        let current: Edge | null = null;
        let start = 0;
        let end = 0;
        for (let i = 0; i <= rowCount; i += 1) {
          let found: Edge | null = null;
          if (i < rowCount) {
            const inside = j > 0 && j < columnCount && mergeGrid[i][j - 1] !== undefined && mergeGrid[i][j - 1] === mergeGrid[i][j];
            found = inside ? null : heavier(j > 0 ? styles[i][j - 1].right : null, j < columnCount ? styles[i][j].left : null);
          }
          if (current && sameEdge(current, found)) {
            end = rowTop(i + 1);
            continue;
          }
          if (current) edge(current, columnLeft(j), start, columnLeft(j), end);
          current = found;
          start = rowTop(i);
          end = rowTop(i + 1);
        }
      }

      const diagonals = (style: Style, box: Local) => {
        if (style.up) edge(style.up, box.x, box.y + box.height, box.x + box.width, box.y);
        if (style.down) edge(style.down, box.x, box.y, box.x + box.width, box.y + box.height);
      };

      for (let i = 0; i < rowCount; i += 1) {
        const row = rowIndexes[i];
        for (let j = 0; j < columnCount; j += 1) {
          if (mergeGrid[i][j]) continue;
          const cell = cells[i][j];
          const style = styles[i][j];
          const column = columnIndexes[j];
          const box: Local = { x: localX(column), y: localY(row), width: geometry.columnWidth(column), height: geometry.rowHeight(row) };
          diagonals(style, box);
          const shown = cell ? display(cell) : null;
          if (!shown) continue;
          const spread = spans.get(i * columnCount + j);
          const rect = spread ? { ...box, width: columnLeft(spread.rectLast + 1) - box.x } : box;
          const span = spread ? { x: columnLeft(spread.first), y: box.y, width: columnLeft(spread.last + 1) - columnLeft(spread.first), height: box.height } : null;
          text(shown, style, rect, blockBox, span);
        }
      }

      for (const merge of blockMerges) {
        const box = mergeBox(merge);
        const style = anchorStyle(merge);
        diagonals(style, box);
        const anchor = sheet.cells.get(merge.top)?.get(merge.left);
        const shown = anchor ? display(anchor) : null;
        if (shown) text(shown, style, box, blockBox, null);
      }

      for (const picture of sheet.pictures) {
        const place = pictureBox(picture, geometry);
        const local: Local = {
          x: columnSegment.offset + place.x - geometry.columnStart(firstColumn),
          y: rowSegment.offset + place.y - geometry.rowStart(firstRow),
          width: place.width,
          height: place.height,
        };
        const box = toBox(local);
        const clip = intersect(box, blockBox);
        if (clip) pictures.push({ kind: "image", image: picture.image, box, clip });
      }
    }
  }

  const heads: Mark[] = [];
  if (plan.head.width > 0) {
    const headText = (value: string, box: Box) => {
      const width = textWidth(value, sans, headSize) * scale;
      heads.push({
        kind: "text",
        text: value,
        x: box.x + (box.width - width) / 2,
        y: box.y + box.height / 2 + headSize * 0.35 * scale,
        size: headSize * scale,
        face: sans,
        color: ink,
        width,
        stretch: 1,
        angle: 0,
        clip: box,
      });
    };
    const headBox = (box: Box) => {
      heads.push({ kind: "fill", box, color: headFill });
      const stroke = (x1: number, y1: number, x2: number, y2: number) =>
        heads.push({ kind: "line", x1, y1, x2, y2, width: Math.max(0.25, 0.5 * scale), color: headLine, dash: null });
      stroke(box.x, box.y, box.x + box.width, box.y);
      stroke(box.x, box.y + box.height, box.x + box.width, box.y + box.height);
      stroke(box.x, box.y, box.x, box.y + box.height);
      stroke(box.x + box.width, box.y, box.x + box.width, box.y + box.height);
    };
    headBox({ x: plan.originX, y: plan.originY, width: plan.head.width * scale, height: plan.head.height * scale });
    for (const segment of plan.columns) {
      for (const column of segment.indexes) {
        const box: Box = {
          x: pageX(segment.offset + geometry.columnStart(column) - geometry.columnStart(segment.indexes[0])),
          y: plan.originY,
          width: geometry.columnWidth(column) * scale,
          height: plan.head.height * scale,
        };
        headBox(box);
        headText(columnName(column), box);
      }
    }
    for (const segment of plan.rows) {
      for (const row of segment.indexes) {
        const box: Box = {
          x: plan.originX,
          y: pageY(segment.offset + geometry.rowStart(row) - geometry.rowStart(segment.indexes[0])),
          width: plan.head.width * scale,
          height: geometry.rowHeight(row) * scale,
        };
        headBox(box);
        headText(String(row + 1), box);
      }
    }
  }

  const marks = [...fills, ...lines, ...words, ...pictures, ...heads];
  if (options.numbers) {
    const label = printableText(texts.page(number + 1, count), pdfCharset());
    const width = textWidth(label, sans, headSize);
    marks.push({
      kind: "text",
      text: label,
      x: (plan.width - width) / 2,
      y: plan.height - marginSizes[options.margins].footer,
      size: headSize,
      face: sans,
      color: ink,
      width,
      stretch: 1,
      angle: 0,
      clip: null,
    });
  }
  return { width: plan.width, height: plan.height, sheet: context.index, marks };
}

function pictureBox(picture: Picture, geometry: Geometry) {
  const point = (column: number, columnOffset: number, row: number, rowOffset: number) => ({
    x: geometry.columnStart(column) + Math.min(columnOffset, geometry.columnWidth(column)),
    y: geometry.rowStart(row) + Math.min(rowOffset, geometry.rowHeight(row)),
  });
  const anchor = picture.anchor;
  if (anchor.kind === "cells") {
    const from = point(anchor.from.column, anchor.from.columnOffset, anchor.from.row, anchor.from.rowOffset);
    const to = point(anchor.to.column, anchor.to.columnOffset, anchor.to.row, anchor.to.rowOffset);
    return { x: from.x, y: from.y, width: Math.max(0, to.x - from.x), height: Math.max(0, to.y - from.y) };
  }
  if (anchor.kind === "cell") {
    const from = point(anchor.from.column, anchor.from.columnOffset, anchor.from.row, anchor.from.rowOffset);
    return { x: from.x, y: from.y, width: anchor.width, height: anchor.height };
  }
  return { x: anchor.x, y: anchor.y, width: anchor.width, height: anchor.height };
}

function shortGeneral(value: number, room: number, measure: (text: string) => number, locale: string) {
  const size = Math.abs(value);
  if (size >= 1e-9 && size < 1e11) {
    for (let decimals = 9; decimals >= 0; decimals -= 1) {
      const text = formatBookNumber(Number(value.toFixed(decimals)), "General", locale);
      if (measure(text) <= room) return text;
    }
  }
  for (let decimals = 5; decimals >= 0; decimals -= 1) {
    const text = formatBookNumber(value, decimals > 0 ? `0.${"0".repeat(decimals)}E+00` : "0E+00", locale);
    if (measure(text) <= room) return text;
  }
  return null;
}

function clampArea(range: Range, extent: Range): Range | null {
  const bottom = Math.min(range.bottom, extent.bottom);
  const right = Math.min(range.right, extent.right);
  return bottom >= range.top && right >= range.left ? { top: range.top, left: range.left, bottom, right } : null;
}

export function layoutBook(book: StyledBook, options: Options, texts: Texts): Layout {
  const display = formatterFor(book, texts);
  const plans: Plan[] = [];
  let cells = 0;
  let formulas = 0;
  const lost = new Set<string>();
  for (const index of [...new Set(options.sheets)].sort((a, b) => a - b)) {
    const sheet = book.sheets[index];
    if (!sheet) continue;
    const extent = contentExtent(book, sheet);
    if (!extent) continue;
    const areas = (options.area && sheet.printArea.length > 0 ? sheet.printArea : [extent]).flatMap((range) => clampArea(range, extent) ?? []);
    if (areas.length === 0) continue;
    const merges = indexMerges(sheet);
    const pictureBottom = sheet.pictures.reduce((bottom, picture) => Math.max(bottom, pictureCells(picture, sheet).bottom), 0);
    const rowCount = Math.max(extent.bottom, pictureBottom, ...areas.map((area) => area.bottom), sheet.titleRows?.[1] ?? 0) + 2;
    const geometry = buildGeometry(book, sheet, merges, display, options.hidden, rowCount);
    const plain = book.styles[0];
    const context: Context = {
      book,
      index,
      sheet,
      geometry,
      merges,
      gridlines: options.gridlines === "on" || (options.gridlines === "file" && sheet.setup.gridLines),
      styleAt: (row, column, cell) => {
        if (cell) return book.styles[cell.style] ?? plain;
        const rowStyle = sheet.rows.get(row)?.style;
        if (rowStyle !== null && rowStyle !== undefined) return book.styles[rowStyle] ?? plain;
        const columnStyle = geometry.columnStyle(column);
        return columnStyle !== null ? (book.styles[columnStyle] ?? plain) : plain;
      },
    };
    for (const area of areas) {
      for (const [row, line] of sheet.cells) {
        if (row < area.top || row > area.bottom || geometry.rowHeight(row) === 0) continue;
        for (const [column, cell] of line) {
          if (column < area.left || column > area.right || geometry.columnWidth(column) === 0 || !cell.value) continue;
          if (cell.value.type === "formula") {
            formulas += 1;
            continue;
          }
          const shown = display(cell);
          if (!shown) continue;
          cells += 1;
          for (const character of shown.lost) lost.add(character);
        }
      }
      plans.push(...planArea(context, area, options));
    }
  }
  return {
    count: plans.length,
    page: (index) => renderPage(plans[index], index, plans.length, options, texts, display),
    size: (index) => ({ width: plans[index].width, height: plans[index].height }),
    cells,
    formulas,
    lost: [...lost],
  };
}
