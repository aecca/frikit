import { strFromU8, unzipSync } from "fflate";
import { attribute, type BookCell, builtinFormats, columnIndexFromRef, decodeXmlEntities, parseSharedStrings, readCell, unprefixed } from "~/lib/xlsx";

export type EdgeStyle =
  | "hair"
  | "thin"
  | "medium"
  | "thick"
  | "dashed"
  | "dotted"
  | "double"
  | "mediumDashed"
  | "dashDot"
  | "mediumDashDot"
  | "dashDotDot"
  | "mediumDashDotDot"
  | "slantDashDot";

export type Edge = { style: EdgeStyle; color: string };

export type Font = { name: string; size: number; bold: boolean; italic: boolean; underline: "single" | "double" | null; strike: boolean; color: string };

export type Horizontal = "general" | "left" | "center" | "right" | "fill" | "justify" | "centerContinuous" | "distributed";

export type Vertical = "top" | "center" | "bottom" | "justify" | "distributed";

export type Style = {
  format: string;
  font: Font;
  fill: string | null;
  left: Edge | null;
  right: Edge | null;
  top: Edge | null;
  bottom: Edge | null;
  up: Edge | null;
  down: Edge | null;
  horizontal: Horizontal;
  vertical: Vertical;
  wrap: boolean;
  shrink: boolean;
  indent: number;
  rotation: number;
};

export type Cell = { value: BookCell | null; style: number };

export type Range = { top: number; left: number; bottom: number; right: number };

export type Paper = "a4" | "letter" | "legal" | "a3";

export type Marker = { column: number; columnOffset: number; row: number; rowOffset: number };

export type Anchor =
  | { kind: "cells"; from: Marker; to: Marker }
  | { kind: "cell"; from: Marker; width: number; height: number }
  | { kind: "absolute"; x: number; y: number; width: number; height: number };

export type Picture = { image: number; anchor: Anchor };

export type BookImage = { bytes: Uint8Array; type: "png" | "jpeg" };

export type ColumnSpan = { first: number; last: number; width: number | null; hidden: boolean; style: number | null };

export type RowInfo = { height: number | null; hidden: boolean; style: number | null };

export type Setup = {
  paper: Paper | null;
  landscape: boolean;
  gridLines: boolean;
  headings: boolean;
  centerX: boolean;
  centerY: boolean;
  acrossFirst: boolean;
};

export type StyledSheet = {
  name: string;
  hidden: boolean;
  cells: Map<number, Map<number, Cell>>;
  rows: Map<number, RowInfo>;
  columns: ColumnSpan[];
  defaultHeight: number;
  defaultWidth: number | null;
  baseWidth: number;
  zeroHeight: boolean;
  merges: Range[];
  printArea: Range[];
  titleRows: [number, number] | null;
  titleColumns: [number, number] | null;
  setup: Setup;
  rowBreaks: number[];
  columnBreaks: number[];
  pictures: Picture[];
  charts: number;
  shapes: number;
  skippedImages: number;
  conditional: boolean;
};

export type StyledBook = { sheets: StyledSheet[]; styles: Style[]; images: BookImage[]; date1904: boolean; chartSheets: number };

export const lastRow = 1_048_575;

export const lastColumn = 16_383;

const emuPerPoint = 12_700;

const themeSlots = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];

const officeTheme = ["FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47", "0563C1", "954F72"];

const basePalette = [
  "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
  "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
  "800000", "008000", "000080", "808000", "800080", "008080", "C0C0C0", "808080",
  "9999FF", "993366", "FFFFCC", "CCFFFF", "660066", "FF8080", "0066CC", "CCCCFF",
  "000080", "FF00FF", "FFFF00", "00FFFF", "800080", "800000", "008080", "0000FF",
  "00CCFF", "CCFFFF", "CCFFCC", "FFFF99", "99CCFF", "FF99CC", "CC99FF", "FFCC99",
  "3366FF", "33CCCC", "99CC00", "FFCC00", "FF9900", "FF6600", "666699", "969696",
  "003366", "339966", "003300", "333300", "993300", "993366", "333399", "333333",
];

const patternShare: Record<string, number> = {
  gray0625: 0.0625,
  gray125: 0.125,
  lightGray: 0.25,
  lightHorizontal: 0.25,
  lightVertical: 0.25,
  lightDown: 0.25,
  lightUp: 0.25,
  lightGrid: 0.4,
  lightTrellis: 0.4,
  mediumGray: 0.5,
  darkHorizontal: 0.5,
  darkVertical: 0.5,
  darkDown: 0.5,
  darkUp: 0.5,
  darkGrid: 0.6,
  darkTrellis: 0.65,
  darkGray: 0.75,
};

const edgeStyles = new Set<string>([
  "hair",
  "thin",
  "medium",
  "thick",
  "dashed",
  "dotted",
  "double",
  "mediumDashed",
  "dashDot",
  "mediumDashDot",
  "dashDotDot",
  "mediumDashDotDot",
  "slantDashDot",
]);

const horizontals = new Set<string>(["general", "left", "center", "right", "fill", "justify", "centerContinuous", "distributed"]);

const verticals = new Set<string>(["top", "center", "bottom", "justify", "distributed"]);

const papers: Record<string, Paper> = { "1": "letter", "5": "legal", "8": "a3", "9": "a4" };

type Palette = { theme: string[]; indexed: string[] };

type Rel = { type: string; target: string; external: boolean };

function truthy(value: string | undefined) {
  return value === "1" || value === "true";
}

function positive(value: string | undefined) {
  const number = Number(value);
  return value !== undefined && Number.isFinite(number) && number >= 0 ? number : null;
}

function tagAttributes(xml: string, tag: string) {
  return new RegExp(`<${tag}\\b([^>]*?)\\/?>`).exec(xml)?.[1];
}

function hsl(hex: string) {
  const [red, green, blue] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const high = Math.max(red, green, blue);
  const low = Math.min(red, green, blue);
  const lightness = (high + low) / 2;
  if (high === low) return [0, 0, lightness];
  const range = high - low;
  const saturation = lightness > 0.5 ? range / (2 - high - low) : range / (high + low);
  const hue = high === red ? (green - blue) / range + (green < blue ? 6 : 0) : high === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return [hue / 6, saturation, lightness];
}

function channel(p: number, q: number, t: number) {
  const turn = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
  if (turn < 1 / 6) return p + (q - p) * 6 * turn;
  if (turn < 1 / 2) return q;
  if (turn < 2 / 3) return p + (q - p) * (2 / 3 - turn) * 6;
  return p;
}

function hex(value: number) {
  return Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, "0");
}

export function tinted(base: string, tint: number) {
  if (!tint) return `#${base.toLowerCase()}`;
  const [hue, saturation, lightness] = hsl(base);
  const shifted = tint < 0 ? lightness * (1 + tint) : lightness * (1 - tint) + tint;
  if (saturation === 0) return `#${hex(shifted).repeat(3)}`;
  const q = shifted < 0.5 ? shifted * (1 + saturation) : shifted + saturation - shifted * saturation;
  const p = 2 * shifted - q;
  return `#${hex(channel(p, q, hue + 1 / 3))}${hex(channel(p, q, hue))}${hex(channel(p, q, hue - 1 / 3))}`;
}

function mix(front: string, back: string, share: number) {
  const parts = [1, 3, 5].map((at) => {
    const top = Number.parseInt(front.slice(at, at + 2), 16) / 255;
    const bottom = Number.parseInt(back.slice(at, at + 2), 16) / 255;
    return hex(top * share + bottom * (1 - share));
  });
  return `#${parts.join("")}`;
}

function colorOf(attributes: string | undefined, palette: Palette, automatic: string | null): string | null {
  if (attributes === undefined || truthy(attribute(attributes, "auto"))) return automatic;
  const rgb = attribute(attributes, "rgb");
  const theme = attribute(attributes, "theme");
  const indexed = attribute(attributes, "indexed");
  let base: string | undefined;
  if (rgb && /^[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?$/.test(rgb)) base = rgb.slice(-6);
  else if (theme !== undefined) base = palette.theme[Number(theme)];
  else if (indexed !== undefined) {
    const index = Number(indexed);
    base = index === 64 ? "000000" : index === 65 ? "FFFFFF" : palette.indexed[index];
  }
  if (!base) return automatic;
  return tinted(base, Number(attribute(attributes, "tint") ?? 0) || 0);
}

function parseTheme(xml: string | undefined) {
  if (!xml) return officeTheme;
  const scheme = /<(?:\w+:)?clrScheme\b[\s\S]*?<\/(?:\w+:)?clrScheme>/.exec(xml)?.[0] ?? "";
  return themeSlots.map((slot, index) => {
    const block = new RegExp(`<(?:\\w+:)?${slot}>([\\s\\S]*?)</(?:\\w+:)?${slot}>`).exec(scheme)?.[1] ?? "";
    const own = /<(?:\w+:)?srgbClr\b[^>]*?\bval="([0-9A-Fa-f]{6})"/.exec(block)?.[1];
    const system = /<(?:\w+:)?sysClr\b[^>]*?\blastClr="([0-9A-Fa-f]{6})"/.exec(block)?.[1];
    return (own ?? system ?? officeTheme[index]).toUpperCase();
  });
}

function parsePalette(styles: string, theme: string[]): Palette {
  const custom = /<indexedColors\b[^>]*>([\s\S]*?)<\/indexedColors>/.exec(styles)?.[1];
  const indexed = custom
    ? [...custom.matchAll(/<rgbColor\b([^>]*?)\/?>/g)].map((match, index) => attribute(match[1], "rgb")?.slice(-6) ?? basePalette[index] ?? "000000")
    : basePalette;
  return { theme, indexed };
}

function underlineOf(attributes: string | undefined): Font["underline"] {
  if (attributes === undefined) return null;
  const value = attribute(attributes, "val") ?? "single";
  if (value === "none") return null;
  return value.startsWith("double") ? "double" : "single";
}

function parseFont(xml: string, palette: Palette): Font {
  const on = (tag: string) => {
    const attributes = tagAttributes(xml, tag);
    if (attributes === undefined) return false;
    const value = attribute(attributes, "val");
    return value === undefined || truthy(value) || value === "on";
  };
  const size = Number(attribute(tagAttributes(xml, "sz") ?? "", "val"));
  return {
    name: attribute(tagAttributes(xml, "name") ?? "", "val") ?? "Calibri",
    size: Number.isFinite(size) && size > 0 ? size : 11,
    bold: on("b"),
    italic: on("i"),
    strike: on("strike"),
    underline: underlineOf(tagAttributes(xml, "u")),
    color: colorOf(tagAttributes(xml, "color"), palette, "#000000") ?? "#000000",
  };
}

function parseFill(xml: string, palette: Palette): string | null {
  const pattern = /<patternFill\b([^>]*?)(?:\/>|>([\s\S]*?)<\/patternFill>)/.exec(xml);
  if (pattern) {
    const body = pattern[2] ?? "";
    const type = attribute(pattern[1], "patternType") ?? (/<(?:fg|bg)Color\b/.test(body) ? "solid" : "none");
    if (type === "none") return null;
    const front = colorOf(tagAttributes(body, "fgColor"), palette, "#000000") ?? "#000000";
    if (type === "solid") return front;
    const back = colorOf(tagAttributes(body, "bgColor"), palette, "#ffffff") ?? "#ffffff";
    return mix(front, back, patternShare[type] ?? 0.5);
  }
  const gradient = /<gradientFill\b[\s\S]*?<\/gradientFill>/.exec(xml)?.[0];
  if (!gradient) return null;
  const stops = [...gradient.matchAll(/<color\b([^>]*?)\/?>/g)].flatMap((match) => colorOf(match[1], palette, null) ?? []);
  if (stops.length === 0) return null;
  return stops.reduce((total, color, index) => mix(color, total, 1 / (index + 1)));
}

function parseEdge(xml: string, names: string[], palette: Palette): Edge | null {
  for (const name of names) {
    const match = new RegExp(`<${name}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${name}>)`).exec(xml);
    if (!match) continue;
    const style = attribute(match[1], "style");
    if (!style || !edgeStyles.has(style)) return null;
    return { style: style as Edge["style"], color: colorOf(tagAttributes(match[2] ?? "", "color"), palette, "#000000") ?? "#000000" };
  }
  return null;
}

type Border = Pick<Style, "left" | "right" | "top" | "bottom" | "up" | "down">;

function parseBorder(attributes: string, xml: string, palette: Palette): Border {
  const diagonal = parseEdge(xml, ["diagonal"], palette);
  return {
    left: parseEdge(xml, ["left", "start"], palette),
    right: parseEdge(xml, ["right", "end"], palette),
    top: parseEdge(xml, ["top"], palette),
    bottom: parseEdge(xml, ["bottom"], palette),
    up: truthy(attribute(attributes, "diagonalUp")) ? diagonal : null,
    down: truthy(attribute(attributes, "diagonalDown")) ? diagonal : null,
  };
}

function block(xml: string, tag: string) {
  return new RegExp(`<${tag}\\b[^>]*?(?:\\/>|>([\\s\\S]*?)<\\/${tag}>)`).exec(xml)?.[1] ?? "";
}

function items(xml: string, tag: string) {
  return [...xml.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${tag}>)`, "g"))].map((match) => ({
    attributes: match[1],
    body: match[2] ?? "",
  }));
}

const plainBorder: Border = { left: null, right: null, top: null, bottom: null, up: null, down: null };

export const plainFont: Font = { name: "Calibri", size: 11, bold: false, italic: false, underline: null, strike: false, color: "#000000" };

export function plainStyle(font: Font = plainFont): Style {
  return { format: "General", font, fill: null, ...plainBorder, horizontal: "general", vertical: "bottom", wrap: false, shrink: false, indent: 0, rotation: 0 };
}

function parseStyles(xml: string, palette: Palette): Style[] {
  const custom = new Map<number, string>();
  for (const { attributes } of items(block(xml, "numFmts"), "numFmt")) {
    const id = Number(attribute(attributes, "numFmtId"));
    const code = attribute(attributes, "formatCode");
    if (Number.isFinite(id) && code !== undefined) custom.set(id, code);
  }
  const fonts = items(block(xml, "fonts"), "font").map(({ body }) => parseFont(body, palette));
  const fills = items(block(xml, "fills"), "fill").map(({ body }) => parseFill(body, palette));
  const borders = items(block(xml, "borders"), "border").map(({ attributes, body }) => parseBorder(attributes, body, palette));
  const styles = items(block(xml, "cellXfs"), "xf").map(({ attributes, body }): Style => {
    const id = (name: string) => Number(attribute(attributes, name) ?? 0) || 0;
    const align = tagAttributes(body, "alignment") ?? "";
    const horizontal = attribute(align, "horizontal") ?? "general";
    const vertical = attribute(align, "vertical") ?? "bottom";
    const rotation = Number(attribute(align, "textRotation") ?? 0);
    const indent = Number(attribute(align, "indent") ?? 0);
    const format = id("numFmtId");
    return {
      format: custom.get(format) ?? builtinFormats[format] ?? "General",
      font: fonts[id("fontId")] ?? fonts[0] ?? plainFont,
      fill: fills[id("fillId")] ?? null,
      ...(borders[id("borderId")] ?? plainBorder),
      horizontal: horizontals.has(horizontal) ? (horizontal as Horizontal) : "general",
      vertical: verticals.has(vertical) ? (vertical as Vertical) : "bottom",
      wrap: truthy(attribute(align, "wrapText")),
      shrink: truthy(attribute(align, "shrinkToFit")),
      indent: Number.isFinite(indent) && indent > 0 ? Math.min(indent, 250) : 0,
      rotation: Number.isFinite(rotation) ? rotation : 0,
    };
  });
  return styles.length > 0 ? styles : [plainStyle(fonts[0])];
}

function cellRef(text: string) {
  const match = /^\$?([A-Za-z]{1,3})?\$?(\d{1,7})?$/.exec(text);
  if (!match || (!match[1] && !match[2])) return null;
  return {
    column: match[1] ? columnIndexFromRef(match[1]) : null,
    row: match[2] ? Number(match[2]) - 1 : null,
  };
}

export function parseRange(text: string): Range | null {
  const [start, end = start] = text.trim().split(":");
  const first = cellRef(start);
  const last = cellRef(end);
  if (!first || !last) return null;
  const range = {
    top: first.row ?? 0,
    left: first.column ?? 0,
    bottom: last.row ?? (first.row === null ? lastRow : first.row),
    right: last.column ?? (first.column === null ? lastColumn : first.column),
  };
  if (first.row === null && last.row === null) {
    range.top = 0;
    range.bottom = lastRow;
  }
  if (first.column === null && last.column === null) {
    range.left = 0;
    range.right = lastColumn;
  }
  return {
    top: Math.min(range.top, range.bottom),
    bottom: Math.max(range.top, range.bottom),
    left: Math.min(range.left, range.right),
    right: Math.max(range.left, range.right),
  };
}

export function splitReferences(formula: string) {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (const character of formula) {
    if (character === "'") quoted = !quoted;
    if (character === "," && !quoted) {
      parts.push(current);
      current = "";
    } else current += character;
  }
  parts.push(current);
  return parts
    .map((part) => {
      const bang = part.lastIndexOf("!");
      const sheet = bang < 0 ? null : part.slice(0, bang).replace(/^'|'$/g, "").replace(/''/g, "'");
      return { sheet, reference: (bang < 0 ? part : part.slice(bang + 1)).trim() };
    })
    .filter((part) => part.reference !== "" && !part.reference.includes("#REF"));
}

function folderOf(path: string) {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash + 1);
}

function resolvePath(from: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts: string[] = [];
  for (const part of `${folderOf(from)}${target}`.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "." && part !== "") parts.push(part);
  }
  return parts.join("/");
}

function relsPathOf(path: string) {
  const folder = folderOf(path);
  return `${folder}_rels/${path.slice(folder.length)}.rels`;
}

function imageType(bytes: Uint8Array): BookImage["type"] | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  return null;
}

function anchorNumber(xml: string, tag: string) {
  const match = new RegExp(`<(?:\\w+:)?${tag}>\\s*(-?\\d+)\\s*<`).exec(xml);
  return match ? Number(match[1]) : Number.NaN;
}

function markerOf(xml: string, tag: "from" | "to"): Marker | null {
  const inner = new RegExp(`<(?:\\w+:)?${tag}>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml)?.[1];
  if (!inner) return null;
  const column = anchorNumber(inner, "col");
  const row = anchorNumber(inner, "row");
  if (!Number.isInteger(column) || !Number.isInteger(row) || column < 0 || row < 0) return null;
  return {
    column,
    row,
    columnOffset: Math.max(0, anchorNumber(inner, "colOff") || 0) / emuPerPoint,
    rowOffset: Math.max(0, anchorNumber(inner, "rowOff") || 0) / emuPerPoint,
  };
}

function extentOf(xml: string) {
  const match = /<(?:\w+:)?ext\b[^>]*?\bcx="(\d+)"[^>]*?\bcy="(\d+)"/.exec(xml);
  return match ? { width: Number(match[1]) / emuPerPoint, height: Number(match[2]) / emuPerPoint } : null;
}

function anchorOf(kind: string, shell: string): Anchor | null {
  const from = markerOf(shell, "from");
  if (kind === "twoCellAnchor") {
    const to = markerOf(shell, "to");
    return from && to ? { kind: "cells", from, to } : null;
  }
  const size = extentOf(shell);
  if (!size || size.width <= 0 || size.height <= 0) return null;
  if (kind === "oneCellAnchor") return from ? { kind: "cell", from, ...size } : null;
  const position = /<(?:\w+:)?pos\b[^>]*?\bx="(-?\d+)"[^>]*?\by="(-?\d+)"/.exec(shell);
  return position ? { kind: "absolute", x: Number(position[1]) / emuPerPoint, y: Number(position[2]) / emuPerPoint, ...size } : null;
}

type Archive = {
  text: (path: string) => string | undefined;
  bytes: (path: string) => Uint8Array | undefined;
  rels: (path: string) => Map<string, Rel>;
};

function openArchive(data: Uint8Array): Archive {
  const files = unzipSync(data, { filter: (file) => !/(?:^|\/)(?:vbaProject\.bin|printerSettings\d*\.bin)$|\/(?:activeX|embeddings)\//i.test(file.name) });
  const names = new Map(Object.keys(files).map((name) => [name.toLowerCase(), name]));
  const bytes = (path: string) => {
    const name = names.get(path.toLowerCase());
    return name === undefined ? undefined : files[name];
  };
  const text = (path: string) => {
    const found = bytes(path);
    return found ? unprefixed(strFromU8(found)) : undefined;
  };
  const rels = (path: string) => {
    const found = new Map<string, Rel>();
    for (const match of (text(relsPathOf(path)) ?? "").matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
      const id = attribute(match[1], "Id");
      const target = attribute(match[1], "Target");
      if (!id || !target) continue;
      const external = attribute(match[1], "TargetMode") === "External";
      const resolved = resolvePath(path, target);
      const direct = target.replace(/^\//, "");
      found.set(id, {
        type: attribute(match[1], "Type") ?? "",
        target: external ? target : bytes(resolved) !== undefined || bytes(direct) === undefined ? resolved : direct,
        external,
      });
    }
    return found;
  };
  return { text, bytes, rels };
}

function relOfType(rels: Map<string, Rel>, suffix: string) {
  for (const rel of rels.values()) if (rel.type.endsWith(suffix) && !rel.external) return rel.target;
  return undefined;
}

type Drawing = Pick<StyledSheet, "pictures" | "charts" | "shapes" | "skippedImages">;

function parseDrawing(archive: Archive, path: string, images: BookImage[], seen: Map<string, number>): Drawing {
  const drawing: Drawing = { pictures: [], charts: 0, shapes: 0, skippedImages: 0 };
  const xml = archive.text(path);
  if (!xml) return drawing;
  const rels = archive.rels(path);
  const content = xml.replace(/<(?:\w+:)?Fallback\b[\s\S]*?<\/(?:\w+:)?Fallback>/g, "");
  for (const match of content.matchAll(/<(?:\w+:)?(twoCellAnchor|oneCellAnchor|absoluteAnchor)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?\1>/g)) {
    const body = match[2];
    const kind = /<(?:\w+:)?(pic|graphicFrame|sp|grpSp|cxnSp|contentPart)\b/.exec(body)?.[1];
    if (!kind) continue;
    if (kind === "graphicFrame") {
      if (/<(?:\w+:)?chart\b/.test(body)) drawing.charts += 1;
      else drawing.shapes += 1;
      continue;
    }
    if (kind !== "pic") {
      drawing.shapes += 1;
      continue;
    }
    if (/<(?:\w+:)?cNvPr\b[^>]*?\bhidden="(?:1|true)"/.test(body)) continue;
    const embed = /<(?:\w+:)?blip\b[^>]*?\b(?:\w+:)?embed="([^"]+)"/.exec(body)?.[1];
    const rel = embed ? rels.get(embed) : undefined;
    const data = rel && !rel.external ? archive.bytes(rel.target) : undefined;
    const type = data ? imageType(data) : null;
    const shell = body.replace(/<(?:\w+:)?(pic|graphicFrame|sp|grpSp|cxnSp)\b[\s\S]*?<\/(?:\w+:)?\1>/g, "");
    const anchor = anchorOf(match[1], shell);
    if (!rel || !data || !type || !anchor) {
      drawing.skippedImages += 1;
      continue;
    }
    let image = seen.get(rel.target);
    if (image === undefined) {
      image = images.length;
      images.push({ bytes: data, type });
      seen.set(rel.target, image);
    }
    drawing.pictures.push({ image, anchor });
  }
  return drawing;
}

function breaksOf(xml: string, tag: string) {
  return items(block(xml, tag), "brk")
    .map(({ attributes }) => Number(attribute(attributes, "id")))
    .filter((id) => Number.isInteger(id) && id > 0);
}

type Names = { printArea: Map<number, string>; titles: Map<number, string> };

function parseSheet(xml: string, context: { shared: string[]; formats: string[]; styles: Style[]; date1904: boolean }) {
  const { shared, formats, styles, date1904 } = context;
  const format = tagAttributes(xml, "sheetFormatPr") ?? "";
  const columns: ColumnSpan[] = items(block(xml, "cols"), "col").flatMap(({ attributes }) => {
    const first = Number(attribute(attributes, "min")) - 1;
    const last = Number(attribute(attributes, "max")) - 1;
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last < first) return [];
    const style = attribute(attributes, "style");
    return [{ first, last: Math.min(last, lastColumn), width: positive(attribute(attributes, "width")), hidden: truthy(attribute(attributes, "hidden")), style: style === undefined ? null : Number(style) || 0 }];
  });
  const cells = new Map<number, Map<number, Cell>>();
  const rows = new Map<number, RowInfo>();
  let nextRow = 0;
  for (const row of items(block(xml, "sheetData"), "row")) {
    const number = Number(attribute(row.attributes, "r"));
    const index = Number.isInteger(number) && number > 0 ? number - 1 : nextRow;
    nextRow = index + 1;
    const style = attribute(row.attributes, "s");
    rows.set(index, {
      height: positive(attribute(row.attributes, "ht")),
      hidden: truthy(attribute(row.attributes, "hidden")),
      style: truthy(attribute(row.attributes, "customFormat")) && style !== undefined ? Number(style) || 0 : null,
    });
    const line = new Map<number, Cell>();
    let nextColumn = 0;
    for (const match of row.body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const reference = attribute(match[1], "r");
      const column = reference ? columnIndexFromRef(reference) : nextColumn;
      nextColumn = column + 1;
      const style = Number(attribute(match[1], "s") ?? 0) || 0;
      line.set(column, { value: readCell(match[1], match[2] ?? "", shared, formats, date1904), style: style < styles.length ? style : 0 });
    }
    if (line.size > 0) cells.set(index, line);
  }
  const merges = items(block(xml, "mergeCells"), "mergeCell").flatMap(({ attributes }) => {
    const range = parseRange(attribute(attributes, "ref") ?? "");
    return range && (range.bottom > range.top || range.right > range.left) ? [range] : [];
  });
  const print = tagAttributes(xml, "printOptions") ?? "";
  const setup = tagAttributes(xml, "pageSetup");
  const page = setup ?? "";
  return {
    cells,
    rows,
    columns,
    defaultHeight: positive(attribute(format, "defaultRowHeight")) || 15,
    defaultWidth: positive(attribute(format, "defaultColWidth")),
    baseWidth: positive(attribute(format, "baseColWidth")) || 8,
    zeroHeight: truthy(attribute(format, "zeroHeight")),
    merges,
    setup: {
      paper: setup === undefined ? null : (papers[attribute(page, "paperSize") ?? "1"] ?? null),
      landscape: attribute(page, "orientation") === "landscape",
      gridLines: truthy(attribute(print, "gridLines")),
      headings: truthy(attribute(print, "headings")),
      centerX: truthy(attribute(print, "horizontalCentered")),
      centerY: truthy(attribute(print, "verticalCentered")),
      acrossFirst: attribute(page, "pageOrder") === "overThenDown",
    },
    rowBreaks: breaksOf(xml, "rowBreaks"),
    columnBreaks: breaksOf(xml, "colBreaks"),
    conditional: /<(?:\w+:)?conditionalFormatting\b/.test(xml),
  };
}

function areasOf(formula: string | undefined, name: string) {
  if (!formula) return [];
  return splitReferences(formula)
    .filter((part) => part.sheet === null || part.sheet === name)
    .flatMap((part) => parseRange(part.reference) ?? []);
}

function titlesOf(formula: string | undefined, name: string) {
  let rows: [number, number] | null = null;
  let columns: [number, number] | null = null;
  for (const range of areasOf(formula, name)) {
    if (range.left === 0 && range.right === lastColumn) rows = [range.top, range.bottom];
    else if (range.top === 0 && range.bottom === lastRow) columns = [range.left, range.right];
  }
  return { rows, columns };
}

function definedNames(workbook: string, sheets: string[]): Names {
  const names: Names = { printArea: new Map(), titles: new Map() };
  for (const { attributes, body } of items(block(workbook, "definedNames"), "definedName")) {
    const name = attribute(attributes, "name");
    const target = name === "_xlnm.Print_Area" ? names.printArea : name === "_xlnm.Print_Titles" ? names.titles : null;
    if (!target) continue;
    const formula = decodeXmlEntities(body);
    const local = attribute(attributes, "localSheetId");
    if (local !== undefined) {
      target.set(Number(local), formula);
      continue;
    }
    const sheet = splitReferences(formula)[0]?.sheet;
    const index = sheet ? sheets.indexOf(sheet) : -1;
    if (index >= 0 && !target.has(index)) target.set(index, formula);
  }
  return names;
}

export function readStyledBook(data: Uint8Array): StyledBook {
  const archive = openArchive(data);
  const root = archive.rels("");
  const workbookPath = relOfType(root, "/officeDocument") ?? "xl/workbook.xml";
  const workbook = archive.text(workbookPath);
  if (workbook === undefined) throw new Error("No workbook");
  const rels = archive.rels(workbookPath);
  const date1904 = /<workbookPr\b[^>]*?\bdate1904="(?:1|true)"/.test(workbook);
  const theme = parseTheme(archive.text(relOfType(rels, "/theme") ?? "xl/theme/theme1.xml"));
  const stylesXml = archive.text(relOfType(rels, "/styles") ?? "xl/styles.xml") ?? "";
  const palette = parsePalette(stylesXml, theme);
  const styles = parseStyles(stylesXml, palette);
  const sharedXml = archive.text(relOfType(rels, "/sharedStrings") ?? "xl/sharedStrings.xml");
  const shared = sharedXml ? parseSharedStrings(sharedXml) : [];
  const formats = styles.map((style) => style.format);
  const entries = items(block(workbook, "sheets"), "sheet").map(({ attributes }, index) => ({
    name: attribute(attributes, "name") ?? `Sheet${index + 1}`,
    hidden: (attribute(attributes, "state") ?? "visible") !== "visible",
    rel: /\b(?:\w+:)?id="([^"]+)"/.exec(attributes)?.[1],
  }));
  const names = definedNames(
    workbook,
    entries.map((entry) => entry.name),
  );
  const images: BookImage[] = [];
  const seen = new Map<string, number>();
  const sheets: StyledSheet[] = [];
  let chartSheets = 0;
  entries.forEach((entry, index) => {
    const rel = entry.rel ? rels.get(entry.rel) : undefined;
    if (rel && !rel.type.endsWith("/worksheet")) {
      if (rel.type.endsWith("/chartsheet")) chartSheets += 1;
      return;
    }
    const path = rel?.target ?? `xl/worksheets/sheet${index + 1}.xml`;
    const xml = archive.text(path);
    if (!xml) return;
    const parsed = parseSheet(xml, { shared, formats, styles, date1904 });
    const drawingRel = /<drawing\b[^>]*?\b(?:\w+:)?id="([^"]+)"/.exec(xml)?.[1];
    const drawingPath = drawingRel ? archive.rels(path).get(drawingRel) : undefined;
    const drawing = drawingPath && !drawingPath.external ? parseDrawing(archive, drawingPath.target, images, seen) : { pictures: [], charts: 0, shapes: 0, skippedImages: 0 };
    const titles = titlesOf(names.titles.get(index), entry.name);
    sheets.push({
      name: entry.name,
      hidden: entry.hidden,
      ...parsed,
      ...drawing,
      printArea: areasOf(names.printArea.get(index), entry.name),
      titleRows: titles.rows,
      titleColumns: titles.columns,
    });
  });
  return { sheets, styles, images, date1904, chartSheets };
}
