import { strFromU8, unzipSync } from "fflate";
import type {
  Across,
  Anchor,
  Block,
  Border,
  Borders,
  Cell,
  DocxDocument,
  Down,
  Figure,
  Font,
  Frame,
  ImageRun,
  LineSpacing,
  Marker,
  Paragraph,
  Row,
  Run,
  Section,
  TabStop,
  Table,
  TextRun,
} from "./model";
import { child, children, descendants, parseXml, path, textOf, type XmlNode } from "./xml";

type Side = "top" | "right" | "bottom" | "left";
type TabRule = TabStop | { at: number; clear: true };
type Edges = Partial<Record<Side | "insideH" | "insideV", Border | null>>;

type RunProps = {
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  shade?: string;
  script?: "super" | "sub" | "base";
  caps?: boolean;
  smallCaps?: boolean;
  hidden?: boolean;
  spacing?: number;
  style?: string;
};

type ParaProps = {
  align?: Paragraph["align"];
  left?: number;
  right?: number;
  firstLine?: number;
  before?: number;
  after?: number;
  line?: LineSpacing;
  shade?: string;
  borders?: Edges;
  numId?: string;
  level?: number;
  pageBreakBefore?: boolean;
  keepNext?: boolean;
  contextual?: boolean;
  tabs?: TabRule[];
  style?: string;
  mark?: RunProps;
  section?: XmlNode;
  frame?: Frame;
};

type CellProps = { shade?: string; borders?: Edges; valign?: Cell["valign"]; padding?: Partial<Record<Side, number>> };

type TableProps = { style?: string; borders?: Edges; padding?: Partial<Record<Side, number>>; indent?: number; align?: Table["align"]; look?: string };

type Conditional = { para: ParaProps; run: RunProps; cell: CellProps };

type Style = { type: string; basedOn?: string; para: ParaProps; run: RunProps; table: TableProps; cell: CellProps; conditional: Map<string, Conditional> };

type Level = { start: number; format: string; text: string; gap: Marker["gap"]; align: Marker["align"]; para: ParaProps; run: RunProps; legal: boolean };

type Numbering = { abstracts: Map<string, Level[]>; nums: Map<string, { abstract: string; starts: Map<number, number>; levels: Map<number, Level> }> };

type Theme = { major?: string; minor?: string };

type Rel = { type: string; target: string; external: boolean };

type Field = { instr: string; result: boolean; emitted: boolean };

type Inline = { runs: Run[]; breaks: number[]; after: Block[]; anchors: { at: number; anchor: Anchor }[]; figures: { at: number; figure: Figure }[] };

type Placement = { x: Across; y: Down; behind: boolean; wrap: boolean; before: number; after: number };

type NoteKind = "footnote" | "endnote";

type Note = { kind: NoteKind; id: string; label: string };

type Context = { para: ParaProps; run: RunProps };

const highlights: Record<string, string> = {
  yellow: "ffff00",
  green: "00ff00",
  cyan: "00ffff",
  magenta: "ff00ff",
  blue: "0000ff",
  red: "ff0000",
  darkBlue: "000080",
  darkCyan: "008080",
  darkGreen: "008000",
  darkMagenta: "800080",
  darkRed: "800000",
  darkYellow: "808000",
  darkGray: "808080",
  lightGray: "c0c0c0",
  black: "000000",
  white: "ffffff",
};

const wingdings: Record<number, string> = { 0xa7: "▪", 0xa8: "■", 0xd8: "➢", 0x76: "❖", 0xfc: "✓", 0x9f: "•", 0x6e: "■", 0x71: "❑", 0x77: "◆", 0xa1: "○", 0x6c: "●", 0xe0: "➔", 0xe8: "➔", 0xf0: "⇨" };

const emptyContext: Context = { para: {}, run: {} };

function number(value: string | undefined) {
  if (value === undefined) return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function twips(value: string | undefined) {
  const parsed = number(value);
  return parsed === undefined ? undefined : parsed / 20;
}

function flag(value: string | undefined) {
  return value !== undefined && !["0", "false", "off", "none"].includes(value);
}

function on(node: XmlNode | undefined) {
  if (!node) return undefined;
  return node.attrs.val === undefined || flag(node.attrs.val);
}

function hex(value: string | undefined) {
  if (value === undefined) return undefined;
  if (/^[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  return "";
}

function defined<T extends object>(base: T, over: T | undefined): T {
  if (!over) return base;
  const result = { ...base } as Record<string, unknown>;
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    if (key === "borders" && result.borders) result.borders = { ...(result.borders as Edges), ...(value as Edges) };
    else if (key === "padding" && result.padding) result.padding = { ...(result.padding as object), ...(value as object) };
    else if (key === "tabs" && result.tabs) result.tabs = [...(result.tabs as TabRule[]), ...(value as TabRule[])];
    else result[key] = value;
  }
  return result as T;
}

function merge<T extends object>(...layers: (T | undefined)[]): T {
  return layers.reduce<T>((sum, layer) => defined(sum, layer), {} as T);
}

function themeFont(name: string | undefined, theme: Theme) {
  if (!name) return undefined;
  return name.startsWith("major") ? theme.major : name.startsWith("minor") ? theme.minor : undefined;
}

function runProps(node: XmlNode | undefined, theme: Theme): RunProps {
  const props: RunProps = {};
  if (!node) return props;
  for (const item of node.children) {
    const value = item.attrs.val;
    if (item.name === "rStyle") props.style = value;
    else if (item.name === "rFonts") props.font = themeFont(item.attrs.asciiTheme ?? item.attrs.hAnsiTheme, theme) ?? item.attrs.ascii ?? item.attrs.hAnsi ?? item.attrs.eastAsia ?? item.attrs.cs;
    else if (item.name === "sz") props.size = (number(value) ?? 20) / 2;
    else if (item.name === "b") props.bold = on(item);
    else if (item.name === "i") props.italic = on(item);
    else if (item.name === "u") props.underline = value !== "none";
    else if (item.name === "strike" || item.name === "dstrike") props.strike = on(item);
    else if (item.name === "color") props.color = hex(value);
    else if (item.name === "highlight") props.highlight = highlights[value ?? ""] ?? "";
    else if (item.name === "shd") props.shade = hex(item.attrs.fill);
    else if (item.name === "vertAlign") props.script = value === "superscript" ? "super" : value === "subscript" ? "sub" : "base";
    else if (item.name === "caps") props.caps = on(item);
    else if (item.name === "smallCaps") props.smallCaps = on(item);
    else if (item.name === "vanish") props.hidden = on(item);
    else if (item.name === "spacing") props.spacing = twips(value);
  }
  return props;
}

function edge(node: XmlNode | undefined): Border | null | undefined {
  if (!node) return undefined;
  const kind = node.attrs.val ?? "single";
  if (kind === "nil" || kind === "none") return null;
  const style = /dash/i.test(kind) ? "dashed" : /dot/i.test(kind) ? "dotted" : /double|triple/i.test(kind) ? "double" : "solid";
  const width = Math.max(0.25, (number(node.attrs.sz) ?? 4) / 8);
  return { width: style === "double" ? Math.max(width, 2.25) : width, color: hex(node.attrs.color) || "000000", style, space: number(node.attrs.space) ?? 0 };
}

function edges(node: XmlNode | undefined): Edges | undefined {
  if (!node) return undefined;
  const result: Edges = {};
  const pick = (side: keyof Edges, ...names: string[]) => {
    for (const name of names) {
      const found = edge(child(node, name));
      if (found !== undefined) {
        result[side] = found;
        return;
      }
    }
  };
  pick("top", "top");
  pick("right", "right", "end");
  pick("bottom", "bottom");
  pick("left", "left", "start");
  pick("insideH", "insideH");
  pick("insideV", "insideV");
  return result;
}

function margins(node: XmlNode | undefined) {
  if (!node) return undefined;
  const result: Partial<Record<Side, number>> = {};
  const pick = (side: Side, ...names: string[]) => {
    for (const name of names) {
      const item = child(node, name);
      if (item && (item.attrs.type ?? "dxa") === "dxa") {
        result[side] = (number(item.attrs.w) ?? 0) / 20;
        return;
      }
    }
  };
  pick("top", "top");
  pick("right", "right", "end");
  pick("bottom", "bottom");
  pick("left", "left", "start");
  return result;
}

const sideAligns: Record<string, "left" | "center" | "right"> = { left: "left", center: "center", right: "right", inside: "left", outside: "right" };

const heightAligns: Record<string, "top" | "center" | "bottom"> = { top: "top", center: "center", bottom: "bottom", inside: "top", outside: "bottom" };

function frameProps(node: XmlNode): Frame | undefined {
  const { attrs } = node;
  if (attrs.dropCap === "drop" || attrs.dropCap === "margin") return undefined;
  const across = sideAligns[attrs.xAlign ?? ""];
  const down = heightAligns[attrs.yAlign ?? ""];
  const from = attrs.vAnchor === "page" ? "page" : attrs.vAnchor === "margin" ? "margin" : "paragraph";
  const width = twips(attrs.w);
  return {
    x: { from: attrs.hAnchor === "page" ? "page" : "margin", offset: twips(attrs.x) ?? 0, ...(across ? { align: across } : {}) },
    y: { from, offset: twips(attrs.y) ?? 0, ...(down && from !== "paragraph" ? { align: down } : {}) },
    ...(width ? { width } : {}),
  };
}

function paraProps(node: XmlNode | undefined, theme: Theme): ParaProps {
  const props: ParaProps = {};
  if (!node) return props;
  for (const item of node.children) {
    const value = item.attrs.val;
    if (item.name === "pStyle") props.style = value;
    else if (item.name === "jc") props.align = value === "center" ? "center" : value === "right" || value === "end" ? "right" : value === "left" || value === "start" ? "left" : "justify";
    else if (item.name === "ind") {
      props.left = twips(item.attrs.left ?? item.attrs.start) ?? props.left;
      props.right = twips(item.attrs.right ?? item.attrs.end) ?? props.right;
      const hanging = twips(item.attrs.hanging);
      props.firstLine = hanging !== undefined ? -hanging : (twips(item.attrs.firstLine) ?? props.firstLine);
    } else if (item.name === "spacing") {
      props.before = flag(item.attrs.beforeAutospacing) ? 14 : (twips(item.attrs.before) ?? props.before);
      props.after = flag(item.attrs.afterAutospacing) ? 14 : (twips(item.attrs.after) ?? props.after);
      const line = number(item.attrs.line);
      if (line !== undefined) {
        const rule = item.attrs.lineRule;
        props.line = rule === "exact" || rule === "atLeast" ? { rule, value: line / 20 } : { rule: "auto", value: line / 240 };
      }
    } else if (item.name === "contextualSpacing") props.contextual = on(item);
    else if (item.name === "shd") props.shade = hex(item.attrs.fill);
    else if (item.name === "pBdr") props.borders = edges(item);
    else if (item.name === "numPr") {
      const id = child(item, "numId")?.attrs.val;
      if (id !== undefined) props.numId = id;
      const level = number(child(item, "ilvl")?.attrs.val);
      if (level !== undefined) props.level = level;
    } else if (item.name === "pageBreakBefore") props.pageBreakBefore = on(item);
    else if (item.name === "keepNext") props.keepNext = on(item);
    else if (item.name === "tabs") {
      props.tabs = children(item, "tab")
        .filter((tab) => tab.attrs.val !== "bar")
        .map((tab): TabRule => {
          const at = (number(tab.attrs.pos) ?? 0) / 20;
          if (tab.attrs.val === "clear") return { at, clear: true };
          return {
            at,
            align: tab.attrs.val === "center" ? "center" : tab.attrs.val === "right" || tab.attrs.val === "end" ? "right" : tab.attrs.val === "decimal" ? "decimal" : "left",
            leader: { dot: ".", hyphen: "-", underscore: "_", heavy: "_", middleDot: "·" }[tab.attrs.leader ?? ""] ?? "",
          };
        });
    } else if (item.name === "rPr") props.mark = runProps(item, theme);
    else if (item.name === "sectPr") props.section = item;
    else if (item.name === "framePr") props.frame = frameProps(item);
  }
  return props;
}

function tabStops(rules: TabRule[] | undefined): TabStop[] {
  const stops = new Map<number, TabStop>();
  for (const rule of rules ?? []) {
    const key = Math.round(rule.at * 20);
    if ("clear" in rule) stops.delete(key);
    else stops.set(key, rule);
  }
  return [...stops.values()].sort((a, b) => a.at - b.at);
}

function cellProps(node: XmlNode | undefined): CellProps {
  const props: CellProps = {};
  if (!node) return props;
  const shade = hex(child(node, "shd")?.attrs.fill);
  if (shade !== undefined) props.shade = shade;
  const borders = edges(child(node, "tcBorders"));
  if (borders) props.borders = borders;
  const valign = child(node, "vAlign")?.attrs.val;
  if (valign) props.valign = valign === "center" || valign === "both" ? "middle" : valign === "bottom" ? "bottom" : "top";
  const padding = margins(child(node, "tcMar"));
  if (padding) props.padding = padding;
  return props;
}

function tableProps(node: XmlNode | undefined): TableProps {
  const props: TableProps = {};
  if (!node) return props;
  props.style = child(node, "tblStyle")?.attrs.val;
  props.borders = edges(child(node, "tblBorders"));
  props.padding = margins(child(node, "tblCellMar"));
  const indent = child(node, "tblInd");
  if (indent && (indent.attrs.type ?? "dxa") === "dxa") props.indent = (number(indent.attrs.w) ?? 0) / 20;
  const align = child(node, "jc")?.attrs.val;
  if (align) props.align = align === "center" ? "center" : align === "right" || align === "end" ? "right" : "left";
  const look = child(node, "tblLook");
  if (look) {
    const bits = Number.parseInt(look.attrs.val ?? "0", 16) || 0;
    const flag = (name: string, mask: number) => (look.attrs[name] !== undefined ? look.attrs[name] === "1" || look.attrs[name] === "true" : (bits & mask) !== 0);
    props.look = [flag("firstRow", 0x20) && "firstRow", flag("lastRow", 0x40) && "lastRow", flag("firstColumn", 0x80) && "firstCol", flag("lastColumn", 0x100) && "lastCol", !flag("noHBand", 0x200) && "hBand", !flag("noVBand", 0x400) && "vBand"]
      .filter(Boolean)
      .join(" ");
  }
  return props;
}

function resolvePart(base: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const piece of target.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== "." && piece) parts.push(piece);
  }
  return parts.join("/");
}

function relsPath(part: string) {
  const slash = part.lastIndexOf("/");
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`;
}

function letters(value: number) {
  const index = (value - 1) % 26;
  return String.fromCharCode(97 + index).repeat(Math.floor((value - 1) / 26) + 1);
}

function roman(value: number) {
  const table: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let rest = value;
  let text = "";
  for (const [amount, symbol] of table) {
    while (rest >= amount) {
      text += symbol;
      rest -= amount;
    }
  }
  return text;
}

export function formatNumber(value: number, format: string) {
  if (format === "none") return "";
  if (value <= 0 && format !== "decimal" && format !== "decimalZero") return String(value);
  if (format === "decimalZero") return value < 10 ? `0${value}` : String(value);
  if (format === "lowerLetter") return letters(value);
  if (format === "upperLetter") return letters(value).toUpperCase();
  if (format === "lowerRoman") return roman(value);
  if (format === "upperRoman") return roman(value).toUpperCase();
  return String(value);
}

export function symbolText(text: string, font: string | undefined) {
  const point = text.codePointAt(0) ?? 0;
  const code = point >= 0xf000 && point <= 0xf0ff ? point - 0xf000 : point;
  if (/wingdings/i.test(font ?? "")) return wingdings[code] ?? "•";
  if (/symbol/i.test(font ?? "") || (point >= 0xf000 && point <= 0xf0ff)) return code === 0x2d ? "−" : code === 0xa8 ? "♦" : "•";
  return text;
}

function imageType(data: Uint8Array): ImageRun["type"] | null {
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return "png";
  if (data[0] === 0xff && data[1] === 0xd8) return "jpeg";
  if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) return "gif";
  if (data[0] === 0x42 && data[1] === 0x4d) return "bmp";
  if ((data[0] === 0x49 && data[1] === 0x49 && data[2] === 0x2a) || (data[0] === 0x4d && data[1] === 0x4d && data[3] === 0x2a)) return "tiff";
  return null;
}

function pixelSize(data: Uint8Array, type: ImageRun["type"]): [number, number] | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (type === "png" && data.length > 24) return [view.getUint32(16), view.getUint32(20)];
  if (type === "gif" && data.length > 10) return [view.getUint16(6, true), view.getUint16(8, true)];
  if (type === "jpeg") {
    let at = 2;
    while (at + 9 < data.length) {
      if (data[at] !== 0xff) return null;
      const marker = data[at + 1];
      const length = view.getUint16(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return [view.getUint16(at + 7), view.getUint16(at + 5)];
      at += 2 + length;
    }
  }
  return null;
}

function styleText(style: string | undefined, name: string) {
  return style?.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, "i"))?.[1].trim().toLowerCase();
}

function styleLength(style: string | undefined, name: string) {
  const match = style?.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*(-?[\\d.]+)(pt|in|cm|mm|px)?`, "i"));
  if (!match) return undefined;
  const value = Number.parseFloat(match[1]);
  const unit = (match[2] ?? "px").toLowerCase();
  return unit === "pt" ? value : unit === "in" ? value * 72 : unit === "cm" ? (value * 72) / 2.54 : unit === "mm" ? (value * 72) / 25.4 : value * 0.75;
}

const acrossFrom: Record<string, Across["from"]> = {
  page: "page",
  margin: "margin",
  column: "margin",
  text: "margin",
  character: "character",
  char: "character",
  leftMargin: "leftMargin",
  insideMargin: "leftMargin",
  "left-margin-area": "leftMargin",
  "inner-margin-area": "leftMargin",
  rightMargin: "rightMargin",
  outsideMargin: "rightMargin",
  "right-margin-area": "rightMargin",
  "outer-margin-area": "rightMargin",
};

const downFrom: Record<string, Down["from"]> = {
  page: "page",
  margin: "margin",
  paragraph: "paragraph",
  line: "paragraph",
  text: "paragraph",
  topMargin: "topMargin",
  insideMargin: "topMargin",
  "top-margin-area": "topMargin",
  "inner-margin-area": "topMargin",
  bottomMargin: "bottomMargin",
  outsideMargin: "bottomMargin",
  "bottom-margin-area": "bottomMargin",
  "outer-margin-area": "bottomMargin",
};

const acrossAlign: Record<string, Across["align"]> = { left: "left", inside: "left", center: "center", right: "right", outside: "right" };

const downAlign: Record<string, Down["align"]> = { top: "top", inside: "top", center: "center", bottom: "bottom", outside: "bottom" };

function textIn(node: XmlNode | undefined) {
  return node ? textOf(node) : "";
}

function emu(value: string | undefined) {
  return (number(value) ?? 0) / 12700;
}

function yes(value: string | undefined) {
  return value === "1" || value === "true" || value === "on";
}

function placementOf(holder: XmlNode): Placement | undefined {
  if (holder.name !== "anchor") return undefined;
  const simple = yes(holder.attrs.simplePos) ? child(holder, "simplePos") : undefined;
  const horizontal = child(holder, "positionH");
  const vertical = child(holder, "positionV");
  const x: Across = simple
    ? { from: "page", offset: emu(simple.attrs.x) }
    : {
        from: acrossFrom[horizontal?.attrs.relativeFrom ?? ""] ?? "margin",
        offset: emu(textIn(child(horizontal, "posOffset"))),
        align: acrossAlign[textIn(child(horizontal, "align")).trim()],
      };
  const y: Down = simple
    ? { from: "page", offset: emu(simple.attrs.y) }
    : {
        from: downFrom[vertical?.attrs.relativeFrom ?? ""] ?? "paragraph",
        offset: emu(textIn(child(vertical, "posOffset"))),
        align: downAlign[textIn(child(vertical, "align")).trim()],
      };
  const wrap = holder.children.some((item) => ["wrapSquare", "wrapTight", "wrapThrough", "wrapTopAndBottom"].includes(item.name));
  return { x, y, behind: yes(holder.attrs.behindDoc), wrap, before: emu(holder.attrs.distT), after: emu(holder.attrs.distB) };
}

function vmlPlacement(shape: XmlNode | undefined): Placement | undefined {
  const style = shape?.attrs.style;
  if (styleText(style, "position") !== "absolute") return undefined;
  const wrap = descendants(shape, "wrap")[0]?.attrs.type ?? "none";
  const x: Across = {
    from: acrossFrom[styleText(style, "mso-position-horizontal-relative") ?? "text"] ?? "margin",
    offset: styleLength(style, "margin-left") ?? styleLength(style, "left") ?? 0,
    align: acrossAlign[styleText(style, "mso-position-horizontal") ?? ""],
  };
  const y: Down = {
    from: downFrom[styleText(style, "mso-position-vertical-relative") ?? "text"] ?? "paragraph",
    offset: styleLength(style, "margin-top") ?? styleLength(style, "top") ?? 0,
    align: downAlign[styleText(style, "mso-position-vertical") ?? ""],
  };
  return { x, y, behind: (number(styleText(style, "z-index")) ?? 0) < 0, wrap: wrap !== "none", before: 0, after: 0 };
}

function cropOf(node: XmlNode | undefined, scale: (value: string | undefined) => number): ImageRun["crop"] {
  if (!node) return undefined;
  const crop = [node.attrs.l ?? node.attrs.cropleft, node.attrs.t ?? node.attrs.croptop, node.attrs.r ?? node.attrs.cropright, node.attrs.b ?? node.attrs.cropbottom].map((value) =>
    Math.min(0.95, Math.max(0, scale(value))),
  ) as [number, number, number, number];
  return crop.some((value) => value > 0.001) && crop[0] + crop[2] < 0.98 && crop[1] + crop[3] < 0.98 ? crop : undefined;
}

function drawingScale(value: string | undefined) {
  return (number(value) ?? 0) / 100000;
}

function vmlScale(value: string | undefined) {
  if (!value) return 0;
  return value.endsWith("f") ? Number.parseFloat(value) / 65536 : Number.parseFloat(value) || 0;
}

function fieldKind(instr: string): TextRun["field"] {
  const name = instr.trim().split(/\s+/)[0]?.toUpperCase();
  if (name === "PAGE") return "page";
  if (name === "NUMPAGES" || name === "SECTIONPAGES") return "pages";
  return undefined;
}

class Styles {
  readonly styles = new Map<string, Style>();
  readonly defaults: { para: ParaProps; run: RunProps };
  readonly defaultPara?: string;
  readonly defaultTable?: string;
  private readonly paraCache = new Map<string, { para: ParaProps; run: RunProps }>();

  constructor(xml: XmlNode | undefined, theme: Theme) {
    const root = child(xml, "styles");
    const docDefaults = child(root, "docDefaults");
    this.defaults = { para: paraProps(path(docDefaults, "pPrDefault", "pPr"), theme), run: runProps(path(docDefaults, "rPrDefault", "rPr"), theme) };
    for (const node of children(root, "style")) {
      const id = node.attrs.styleId;
      if (!id) continue;
      const type = node.attrs.type ?? "paragraph";
      const conditional = new Map<string, Conditional>();
      for (const item of children(node, "tblStylePr")) {
        const cell = cellProps(child(item, "tcPr"));
        const tableBorders = edges(path(item, "tblPr", "tblBorders"));
        if (tableBorders) cell.borders = { ...tableBorders, ...cell.borders };
        conditional.set(item.attrs.type ?? "", { para: paraProps(child(item, "pPr"), theme), run: runProps(child(item, "rPr"), theme), cell });
      }
      this.styles.set(id, {
        type,
        basedOn: child(node, "basedOn")?.attrs.val,
        para: paraProps(child(node, "pPr"), theme),
        run: runProps(child(node, "rPr"), theme),
        table: tableProps(child(node, "tblPr")),
        cell: cellProps(child(node, "tcPr")),
        conditional,
      });
      if (node.attrs.default === "1" || node.attrs.default === "true") {
        if (type === "paragraph") this.defaultPara = id;
        if (type === "table") this.defaultTable = id;
      }
    }
  }

  chain(id: string | undefined) {
    const list: Style[] = [];
    const seen = new Set<string>();
    let current = id;
    while (current && !seen.has(current)) {
      seen.add(current);
      const style = this.styles.get(current);
      if (!style) break;
      list.unshift(style);
      current = style.basedOn;
    }
    return list;
  }

  paragraph(id: string | undefined) {
    const key = id ?? "";
    let found = this.paraCache.get(key);
    if (!found) {
      const chain = this.chain(id ?? this.defaultPara);
      found = { para: merge(...chain.map((style) => style.para)), run: merge(...chain.map((style) => style.run)) };
      this.paraCache.set(key, found);
    }
    return found;
  }

  character(id: string | undefined) {
    return merge(...this.chain(id).map((style) => style.run));
  }

  table(id: string | undefined) {
    const chain = this.chain(id ?? this.defaultTable);
    const conditional = new Map<string, Conditional>();
    for (const style of chain) {
      for (const [type, value] of style.conditional) {
        const before = conditional.get(type);
        conditional.set(type, before ? { para: merge(before.para, value.para), run: merge(before.run, value.run), cell: merge(before.cell, value.cell) } : value);
      }
    }
    return {
      table: merge(...chain.map((style) => style.table)),
      cell: merge(...chain.map((style) => style.cell)),
      para: merge(...chain.map((style) => style.para)),
      run: merge(...chain.map((style) => style.run)),
      conditional,
    };
  }
}

function readNumbering(xml: XmlNode | undefined, theme: Theme): Numbering {
  const root = child(xml, "numbering");
  const abstracts = new Map<string, Level[]>();
  const links = new Map<string, string>();
  const readLevel = (node: XmlNode): Level => ({
    start: number(child(node, "start")?.attrs.val) ?? 1,
    format: child(node, "numFmt")?.attrs.val ?? "decimal",
    text: child(node, "lvlText")?.attrs.val ?? "",
    gap: child(node, "suff")?.attrs.val === "space" ? "space" : child(node, "suff")?.attrs.val === "nothing" ? "none" : "tab",
    align: child(node, "lvlJc")?.attrs.val === "right" || child(node, "lvlJc")?.attrs.val === "end" ? "right" : child(node, "lvlJc")?.attrs.val === "center" ? "center" : "left",
    para: paraProps(child(node, "pPr"), theme),
    run: runProps(child(node, "rPr"), theme),
    legal: on(child(node, "isLgl")) ?? false,
  });
  const pending: [string, string][] = [];
  for (const node of children(root, "abstractNum")) {
    const id = node.attrs.abstractNumId;
    if (id === undefined) continue;
    const levels: Level[] = [];
    for (const level of children(node, "lvl")) levels[number(level.attrs.ilvl) ?? levels.length] = readLevel(level);
    abstracts.set(id, levels);
    const styleLink = child(node, "styleLink")?.attrs.val;
    if (styleLink) links.set(styleLink, id);
    const numStyleLink = child(node, "numStyleLink")?.attrs.val;
    if (numStyleLink && levels.length === 0) pending.push([id, numStyleLink]);
  }
  for (const [id, link] of pending) {
    const target = links.get(link);
    if (target) abstracts.set(id, abstracts.get(target) ?? []);
  }
  const nums = new Map<string, { abstract: string; starts: Map<number, number>; levels: Map<number, Level> }>();
  for (const node of children(root, "num")) {
    const id = node.attrs.numId;
    const abstract = child(node, "abstractNumId")?.attrs.val;
    if (id === undefined || abstract === undefined) continue;
    const starts = new Map<number, number>();
    const levels = new Map<number, Level>();
    for (const override of children(node, "lvlOverride")) {
      const level = number(override.attrs.ilvl) ?? 0;
      const start = number(child(override, "startOverride")?.attrs.val);
      if (start !== undefined) starts.set(level, start);
      const redefined = child(override, "lvl");
      if (redefined) levels.set(level, readLevel(redefined));
    }
    nums.set(id, { abstract, starts, levels });
  }
  return { abstracts, nums };
}

class Package {
  readonly theme: Theme;
  readonly styles: Styles;
  readonly numbering: Numbering;
  readonly tab: number;
  readonly counters = new Map<string, (number | undefined)[]>();
  readonly started = new Set<string>();
  readonly fields: Field[] = [];
  readonly notes: Note[] = [];
  private readonly noteFormats: Record<NoteKind, string>;
  private readonly noteSources = new Map<NoteKind, { part: string; nodes: Map<string, XmlNode> } | undefined>();
  private fallback?: Font;
  private readonly relCache = new Map<string, Map<string, Rel>>();

  constructor(
    readonly entries: Record<string, Uint8Array>,
    readonly main: string,
  ) {
    const rels = this.rels(main);
    const partOf = (suffix: string) => [...rels.values()].find((rel) => rel.type.endsWith(suffix) && !rel.external)?.target;
    const themeXml = this.xml(partOf("/theme"));
    const fonts = path(themeXml, "theme", "themeElements", "fontScheme");
    this.theme = { major: path(fonts, "majorFont", "latin")?.attrs.typeface, minor: path(fonts, "minorFont", "latin")?.attrs.typeface };
    this.styles = new Styles(this.xml(partOf("/styles")), this.theme);
    this.numbering = readNumbering(this.xml(partOf("/numbering")), this.theme);
    const settings = path(this.xml(partOf("/settings")), "settings");
    this.tab = (number(child(settings, "defaultTabStop")?.attrs.val) ?? 720) / 20;
    this.noteFormats = {
      footnote: path(settings, "footnotePr", "numFmt")?.attrs.val ?? "decimal",
      endnote: path(settings, "endnotePr", "numFmt")?.attrs.val ?? "lowerRoman",
    };
  }

  noteSource(kind: NoteKind) {
    if (!this.noteSources.has(kind)) {
      const part = [...this.rels(this.main).values()].find((rel) => rel.type.endsWith(`/${kind}s`) && !rel.external)?.target;
      const nodes = new Map<string, XmlNode>();
      for (const node of children(child(this.xml(part), `${kind}s`), kind)) {
        const type = node.attrs.type ?? "normal";
        if (node.attrs.id !== undefined && type === "normal") nodes.set(node.attrs.id, node);
      }
      this.noteSources.set(kind, part ? { part, nodes } : undefined);
    }
    return this.noteSources.get(kind);
  }

  note(kind: NoteKind, id: string) {
    if (!this.noteSource(kind)?.nodes.has(id)) return undefined;
    const known = this.notes.find((note) => note.kind === kind && note.id === id);
    if (known) return known.label;
    const label = formatNumber(this.notes.filter((note) => note.kind === kind).length + 1, this.noteFormats[kind]);
    this.notes.push({ kind, id, label });
    return label;
  }

  xml(part: string | undefined) {
    if (!part) return undefined;
    const data = this.entries[part];
    return data ? parseXml(strFromU8(data)) : undefined;
  }

  rels(part: string) {
    let found = this.relCache.get(part);
    if (!found) {
      found = new Map();
      for (const node of children(child(this.xml(relsPath(part)), "Relationships"), "Relationship")) {
        const external = node.attrs.TargetMode === "External";
        const target = node.attrs.Target ?? "";
        found.set(node.attrs.Id ?? "", { type: node.attrs.Type ?? "", target: external ? target : resolvePart(part, target), external });
      }
      this.relCache.set(part, found);
    }
    return found;
  }

  defaultFont(): Font {
    if (!this.fallback) {
      const run = merge(this.styles.defaults.run, this.styles.paragraph(undefined).run);
      this.fallback = { name: run.font ?? this.theme.minor ?? "Times New Roman", size: run.size ?? 10, bold: run.bold ?? false, italic: run.italic ?? false };
    }
    return this.fallback;
  }
}

class PartReader {
  private readonly rels: Map<string, Rel>;
  private readonly styleOf = new WeakMap<Paragraph, { id: string; contextual: boolean }>();

  constructor(
    private readonly pkg: Package,
    private readonly part: string,
    private readonly label?: string,
  ) {
    this.rels = pkg.rels(part);
  }

  blocks(container: XmlNode | undefined, context: Context = emptyContext, out: Block[] = [], sections?: (props: XmlNode, blocks: Block[]) => Block[]): Block[] {
    let current = out;
    for (const node of container?.children ?? []) {
      if (node.name === "p") {
        const section = this.paragraph(node, context, current);
        if (section && sections) current = sections(section, current);
      } else if (node.name === "tbl") current.push(this.table(node, context));
      else if (node.name === "sdt") this.blocks(child(node, "sdtContent"), context, current);
      else if (node.name === "customXml" || node.name === "ins" || node.name === "moveTo") this.blocks(node, context, current);
      else if (node.name === "AlternateContent") this.blocks(child(node, "Choice") ?? child(node, "Fallback"), context, current);
    }
    return current;
  }

  private font(props: RunProps): Font {
    const base = this.pkg.defaultFont();
    return { name: props.font ?? base.name, size: props.size ?? base.size, bold: props.bold ?? false, italic: props.italic ?? false };
  }

  private paragraph(node: XmlNode, context: Context, out: Block[]): XmlNode | undefined {
    const { styles } = this.pkg;
    const direct = paraProps(child(node, "pPr"), this.pkg.theme);
    const style = styles.paragraph(direct.style);
    const numId = direct.numId ?? style.para.numId;
    const levelIndex = direct.level ?? style.para.level ?? 0;
    const level = numId && numId !== "0" ? this.level(numId, levelIndex) : undefined;
    const plain = direct.style === undefined;
    const props = plain ? merge(styles.defaults.para, style.para, context.para, level?.para, direct) : merge(styles.defaults.para, context.para, style.para, level?.para, direct);
    const base = plain ? merge(styles.defaults.run, style.run, context.run) : merge(styles.defaults.run, context.run, style.run);
    const mark = merge(base, direct.mark);
    const inline: Inline = { runs: [], breaks: [], after: [], anchors: [], figures: [] };
    this.inline(node.children, base, inline);
    const font = this.font(mark);
    const make = (runs: Run[], first: boolean): Paragraph => ({
      kind: "paragraph",
      runs,
      font,
      align: props.align ?? "left",
      left: props.left ?? 0,
      right: props.right ?? 0,
      firstLine: first ? (props.firstLine ?? 0) : 0,
      before: first ? (props.before ?? 0) : 0,
      after: props.after ?? 0,
      line: props.line ?? { rule: "auto", value: 1 },
      tabs: tabStops(props.tabs),
      shade: props.shade || undefined,
      borders: this.borders(props.borders),
      keepNext: props.keepNext ?? false,
      ...(props.frame ? { frame: props.frame } : {}),
    });
    if (props.pageBreakBefore) out.push({ kind: "pageBreak" });
    const pieces = [0, ...inline.breaks, inline.runs.length];
    const last = pieces.length - 2;
    const pieceOf = (at: number) => {
      let index = 0;
      while (index < last && pieces[index + 1] <= at) index += 1;
      return index;
    };
    for (let index = 0; index <= last; index += 1) {
      const runs = inline.runs.slice(pieces[index], pieces[index + 1]);
      const anchors = inline.anchors.filter((item) => pieceOf(item.at) === index).map((item) => item.anchor);
      const figures = inline.figures.filter((item) => pieceOf(item.at) === index).map((item) => item.figure);
      if (index > 0 && index === last && runs.length === 0 && anchors.length === 0 && figures.length === 0) {
        out.push({ kind: "pageBreak" });
        break;
      }
      const paragraph = make(runs, index === 0);
      if (anchors.length > 0) paragraph.anchors = anchors;
      if (index === 0 && level && numId) paragraph.marker = this.marker(numId, levelIndex, level, mark);
      if (index > 0) out.push({ kind: "pageBreak" });
      out.push(...figures);
      if (index === 0) this.contextual(paragraph, out, direct.style ?? styles.defaultPara ?? "", props.contextual ?? false);
      out.push(paragraph);
    }
    out.push(...inline.after);
    return direct.section;
  }

  private contextual(paragraph: Paragraph, out: Block[], id: string, contextual: boolean) {
    const previous = out[out.length - 1];
    if (previous?.kind === "paragraph") {
      const before = this.styleOf.get(previous);
      if (before && before.id === id) {
        if (before.contextual) previous.after = 0;
        if (contextual) paragraph.before = 0;
      }
    }
    this.styleOf.set(paragraph, { id, contextual });
  }

  private borders(source: Edges | undefined): Borders {
    const result: Borders = {};
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const border = source?.[side];
      if (border) result[side] = border;
    }
    return result;
  }

  private level(numId: string, index: number) {
    const num = this.pkg.numbering.nums.get(numId);
    if (!num) return undefined;
    return num.levels.get(index) ?? this.pkg.numbering.abstracts.get(num.abstract)?.[index];
  }

  private marker(numId: string, index: number, level: Level, mark: RunProps): Marker | undefined {
    const { numbering, counters, started } = this.pkg;
    const num = numbering.nums.get(numId)!;
    const levels = numbering.abstracts.get(num.abstract) ?? [];
    const levelAt = (at: number) => num.levels.get(at) ?? levels[at];
    let counts = counters.get(num.abstract);
    if (!counts) {
      counts = [];
      counters.set(num.abstract, counts);
    }
    if (!started.has(numId)) {
      started.add(numId);
      for (const [at, start] of num.starts) counts[at] = start - 1;
    }
    counts[index] = (counts[index] ?? level.start - 1) + 1;
    for (let deeper = index + 1; deeper < 9; deeper += 1) counts[deeper] = undefined;
    const run = merge(mark, level.run);
    let text: string;
    if (level.format === "bullet") text = symbolText(level.text, run.font);
    else
      text = level.text.replace(/%(\d)/g, (_, digit: string) => {
        const at = Number(digit) - 1;
        const other = levelAt(at);
        const value = counts[at] ?? other?.start ?? 1;
        return formatNumber(value, level.legal && at !== index ? "decimal" : (other?.format ?? "decimal"));
      });
    if (!text) return undefined;
    const symbolic = /symbol|wingdings|webdings/i.test(run.font ?? "");
    return {
      text,
      font: this.font(symbolic ? { ...run, font: mark.font } : run),
      color: run.color || undefined,
      gap: level.gap,
      align: level.align,
    };
  }

  private inline(nodes: XmlNode[], base: RunProps, state: Inline) {
    for (const node of nodes) {
      if (node.name === "r") this.run(node, base, state);
      else if (node.name === "fldSimple") {
        const kind = fieldKind(node.attrs.instr ?? "");
        if (kind) {
          const first = descendants(node, "r")[0];
          const props = merge(base, runProps(child(first, "rPr"), this.pkg.theme));
          this.text("1", props, state, kind);
        } else this.inline(node.children, base, state);
      } else if (node.name === "sdt") this.inline(child(node, "sdtContent")?.children ?? [], base, state);
      else if (["hyperlink", "ins", "moveTo", "smartTag", "customXml", "sdtContent", "bdo", "dir"].includes(node.name)) this.inline(node.children, base, state);
      else if (node.name === "AlternateContent") this.inline((child(node, "Choice") ?? child(node, "Fallback"))?.children ?? [], base, state);
      else if (node.name === "oMathPara" || node.name === "oMath") {
        const text = descendants(node, "t").map(textOf).join("");
        if (text) this.text(text, merge(base, { italic: true }), state);
      }
    }
  }

  private run(node: XmlNode, base: RunProps, state: Inline) {
    const direct = runProps(child(node, "rPr"), this.pkg.theme);
    const props = merge(base, this.pkg.styles.character(direct.style), direct);
    const fields = this.pkg.fields;
    for (const item of node.children) {
      if (item.name === "fldChar") {
        const type = item.attrs.fldCharType;
        if (type === "begin") fields.push({ instr: "", result: false, emitted: false });
        else if (type === "separate" || type === "end") {
          const field = fields[fields.length - 1];
          if (field && !field.result) {
            field.result = true;
            const kind = fieldKind(field.instr);
            if (kind) {
              if (fields.slice(0, -1).every((open) => open.result) && !props.hidden) this.text("1", props, state, kind);
              field.emitted = true;
            }
          }
          if (type === "end") fields.pop();
        }
        continue;
      }
      if (item.name === "instrText") {
        const field = fields[fields.length - 1];
        if (field && !field.result) field.instr += textOf(item);
        continue;
      }
      if (fields.some((field) => !field.result || field.emitted) || props.hidden) continue;
      if (item.name === "t") this.text(textOf(item), props, state);
      else if (item.name === "tab" || item.name === "ptab") state.runs.push({ kind: "tab", font: this.font(props), underline: props.underline ?? false });
      else if (item.name === "br") {
        if (item.attrs.type === "page") state.breaks.push(state.runs.length);
        else state.runs.push({ kind: "break" });
      } else if (item.name === "cr") state.runs.push({ kind: "break" });
      else if (item.name === "noBreakHyphen") this.text("‑", props, state);
      else if (item.name === "footnoteReference" || item.name === "endnoteReference") {
        const label = this.pkg.note(item.name === "footnoteReference" ? "footnote" : "endnote", item.attrs.id ?? "");
        if (label) this.text(label, props.script === "super" ? props : merge(props, { script: "super" }), state);
      } else if (item.name === "footnoteRef" || item.name === "endnoteRef") {
        if (this.label) this.text(this.label, props.script === "super" ? props : merge(props, { script: "super" }), state);
      }
      else if (item.name === "sym") {
        const code = Number.parseInt(item.attrs.char ?? "", 16);
        if (Number.isFinite(code)) this.text(symbolText(String.fromCodePoint(code), item.attrs.font), props, state);
      } else if (item.name === "drawing") this.drawing(item, state);
      else if (item.name === "pict" || item.name === "object") this.vml(item, state);
      else if (item.name === "AlternateContent") {
        const chosen = child(item, "Choice") ?? child(item, "Fallback");
        for (const inner of chosen?.children ?? []) {
          if (inner.name === "drawing") this.drawing(inner, state);
          else if (inner.name === "pict") this.vml(inner, state);
        }
      }
    }
  }

  private text(text: string, props: RunProps, state: Inline, field?: TextRun["field"]) {
    if (!text) return;
    const small = props.smallCaps && !props.caps;
    const font = this.font(props);
    if (small) font.size = Math.round(font.size * 0.8 * 10) / 10;
    const run: TextRun = {
      kind: "text",
      text: props.caps || small ? text.toUpperCase() : text,
      font,
      underline: props.underline ?? false,
      strike: props.strike ?? false,
      color: props.color || undefined,
      highlight: props.highlight || props.shade || undefined,
      script: props.script === "super" || props.script === "sub" ? props.script : undefined,
      spacing: props.spacing || undefined,
      field,
    };
    const last = state.runs[state.runs.length - 1];
    const broken = state.breaks[state.breaks.length - 1] === state.runs.length;
    if (!field && !broken && last?.kind === "text" && !last.field && same(last, run)) last.text += run.text;
    else state.runs.push(run);
  }

  private picture(id: string | undefined, width: number | undefined, height: number | undefined, crop: ImageRun["crop"]): ImageRun | undefined {
    const rel = id ? this.rels.get(id) : undefined;
    if (!rel || rel.external) return undefined;
    const data = this.pkg.entries[rel.target];
    if (!data) return undefined;
    const type = imageType(data);
    if (!type) return undefined;
    const pixels = pixelSize(data, type);
    const w = width ?? (pixels ? pixels[0] * 0.75 : undefined);
    const h = height ?? (pixels ? pixels[1] * 0.75 : undefined);
    if (!w || !h) return undefined;
    return crop ? { kind: "image", data, type, width: w, height: h, crop } : { kind: "image", data, type, width: w, height: h };
  }

  private place(image: ImageRun, placement: Placement | undefined, state: Inline) {
    if (!placement) state.runs.push(image);
    else if (placement.wrap) {
      const before = placement.before + (placement.y.from === "paragraph" && !placement.y.align ? Math.max(0, placement.y.offset) : 0);
      state.figures.push({ at: state.runs.length, figure: { kind: "figure", image, x: placement.x, before, after: placement.after } });
    } else state.anchors.push({ at: state.runs.length, anchor: { image, x: placement.x, y: placement.y, behind: placement.behind } });
  }

  private drawing(node: XmlNode, state: Inline) {
    const holder = child(node, "inline") ?? child(node, "anchor");
    if (!holder || yes(child(holder, "docPr")?.attrs.hidden)) return;
    const extent = child(holder, "extent");
    const width = emu(extent?.attrs.cx);
    const height = emu(extent?.attrs.cy);
    const data = path(holder, "graphic", "graphicData");
    const blip = descendants(data, "blip")[0];
    if (blip?.attrs.embed) {
      const image = this.picture(blip.attrs.embed, width || undefined, height || undefined, cropOf(descendants(data, "srcRect")[0], drawingScale));
      if (image) this.place(image, placementOf(holder), state);
      return;
    }
    for (const box of descendants(data, "txbxContent")) this.blocks(box, emptyContext, state.after);
  }

  private vml(node: XmlNode, state: Inline) {
    const shape = descendants(node, "shape")[0] ?? descendants(node, "rect")[0];
    const source = descendants(node, "imagedata")[0];
    if (source?.attrs.id) {
      const style = shape?.attrs.style;
      const image = this.picture(source.attrs.id, styleLength(style, "width"), styleLength(style, "height"), cropOf(source, vmlScale));
      if (image) this.place(image, vmlPlacement(shape), state);
      return;
    }
    for (const box of descendants(node, "txbxContent")) this.blocks(box, emptyContext, state.after);
  }

  private table(node: XmlNode, context: Context): Table {
    const direct = tableProps(child(node, "tblPr"));
    const style = this.pkg.styles.table(direct.style);
    const table = merge(style.table, direct);
    const look = new Set((table.look ?? "firstRow firstCol hBand").split(" "));
    const columns = children(child(node, "tblGrid"), "gridCol").map((column) => (number(column.attrs.w) ?? 0) / 20);
    const rowNodes = this.rowsOf(node);
    type Raw = { node: XmlNode; props: CellProps; span: number; merge?: "restart" | "continue"; at: number; width?: number };
    const raw: Raw[][] = rowNodes.map((row) => {
      let at = number(path(row, "trPr", "gridBefore")?.attrs.val) ?? 0;
      return this.cellsOf(row).map((cell) => {
        const tcPr = child(cell, "tcPr");
        const span = Math.max(1, number(child(tcPr, "gridSpan")?.attrs.val) ?? 1);
        const vMerge = child(tcPr, "vMerge");
        const width = child(tcPr, "tcW");
        const item: Raw = {
          node: cell,
          props: cellProps(tcPr),
          span,
          merge: vMerge ? (vMerge.attrs.val === "restart" ? "restart" : "continue") : undefined,
          at,
          width: width && (width.attrs.type ?? "dxa") === "dxa" ? (number(width.attrs.w) ?? 0) / 20 : undefined,
        };
        at += span;
        return item;
      });
    });
    const totalColumns = Math.max(columns.length, ...raw.map((row) => row.reduce((sum, cell) => Math.max(sum, cell.at + cell.span), 0)));
    while (columns.length < totalColumns) columns.push(0);
    for (let at = 0; at < columns.length; at += 1) {
      if (columns[at] > 0) continue;
      const owner = raw.flat().find((cell) => cell.at === at && cell.span === 1 && cell.width);
      columns[at] = owner?.width ?? 72;
    }
    const headerRows = look.has("firstRow") ? 1 : 0;
    const rows: Row[] = raw.map((cells, rowIndex) => {
      const height = path(rowNodes[rowIndex], "trPr", "trHeight");
      const whole = on(path(rowNodes[rowIndex], "trPr", "cantSplit"));
      return {
        ...(whole ? { whole } : {}),
        height: height ? (number(height.attrs.val) ?? 0) / 20 : undefined,
        cells: cells.flatMap((cell): Cell[] => {
          if (cell.merge === "continue") return [];
          let rowSpan = 1;
          if (cell.merge === "restart") {
            for (let next = rowIndex + 1; next < raw.length; next += 1) {
              const below = raw[next].find((other) => other.at === cell.at);
              if (below?.merge !== "continue") break;
              rowSpan += 1;
            }
          }
          const lastColumn = cell.at + cell.span >= columns.length;
          const lastRow = rowIndex + rowSpan >= raw.length;
          const types = ["wholeTable"];
          const band = rowIndex - headerRows;
          const total = look.has("lastRow") && lastRow;
          if (look.has("hBand") && band >= 0 && !total) types.push(band % 2 === 0 ? "band1Horz" : "band2Horz");
          const column = cell.at - (look.has("firstCol") ? 1 : 0);
          if (look.has("vBand") && column >= 0 && !(look.has("lastCol") && lastColumn)) types.push(column % 2 === 0 ? "band1Vert" : "band2Vert");
          if (look.has("firstCol") && cell.at === 0) types.push("firstCol");
          if (look.has("lastCol") && lastColumn) types.push("lastCol");
          if (look.has("lastRow") && lastRow) types.push("lastRow");
          if (look.has("firstRow") && rowIndex === 0) types.push("firstRow");
          const conditions = types.map((type) => style.conditional.get(type)).filter((item): item is Conditional => item !== undefined);
          const cellStyle = merge(style.cell, ...conditions.map((item) => item.cell), cell.props);
          const outer = table.borders ?? {};
          const pick = (side: Side, inside: boolean) => {
            const own = cell.props.borders?.[side];
            if (own !== undefined) return own;
            for (const item of [...conditions].reverse()) {
              const found = item.cell.borders?.[side];
              if (found !== undefined) return found;
            }
            return inside ? (side === "top" || side === "bottom" ? outer.insideH : outer.insideV) : outer[side];
          };
          const borders: Borders = {};
          const sides: [Side, boolean][] = [
            ["top", rowIndex > 0],
            ["bottom", !lastRow],
            ["left", cell.at > 0],
            ["right", !lastColumn],
          ];
          for (const [side, inside] of sides) {
            const border = pick(side, inside);
            if (border) borders[side] = border;
          }
          const padding = merge<Partial<Record<Side, number>>>({ top: 0, bottom: 0, left: 5.4, right: 5.4 }, table.padding, cellStyle.padding);
          const cellContext: Context = {
            para: merge(context.para, style.para, ...conditions.map((item) => item.para)),
            run: merge(context.run, style.run, ...conditions.map((item) => item.run)),
          };
          return [
            {
              blocks: this.blocks(cell.node, cellContext),
              span: cell.span,
              rowSpan,
              width: columns.slice(cell.at, cell.at + cell.span).reduce((sum, value) => sum + value, 0),
              shade: cellStyle.shade || undefined,
              borders,
              valign: cellStyle.valign ?? "top",
              padding: [padding.top ?? 0, padding.right ?? 0, padding.bottom ?? 0, padding.left ?? 0],
            },
          ];
        }),
      };
    });
    return { kind: "table", columns, rows, indent: table.indent ?? 0, align: table.align ?? "left" };
  }

  private rowsOf(node: XmlNode): XmlNode[] {
    return node.children.flatMap((item) =>
      item.name === "tr" ? [item] : item.name === "sdt" ? this.rowsOf(child(item, "sdtContent") ?? item) : item.name === "customXml" || item.name === "ins" ? this.rowsOf(item) : [],
    );
  }

  private cellsOf(node: XmlNode): XmlNode[] {
    return node.children.flatMap((item) =>
      item.name === "tc" ? [item] : item.name === "sdt" ? this.cellsOf(child(item, "sdtContent") ?? item) : item.name === "customXml" ? this.cellsOf(item) : [],
    );
  }

  section(props: XmlNode | undefined, blocks: Block[], previous: Section | undefined): Section {
    const size = child(props, "pgSz");
    const margin = child(props, "pgMar");
    const width = twips(size?.attrs.w) ?? 612;
    const height = twips(size?.attrs.h) ?? 792;
    const landscape = size?.attrs.orient === "landscape";
    const value = (name: string, fallback: number) => Math.abs(twips(margin?.attrs[name]) ?? fallback);
    const section: Section = {
      width: landscape && width < height ? height : width,
      height: landscape && width < height ? width : height,
      margins: {
        top: value("top", 72),
        right: value("right", 72),
        bottom: value("bottom", 72),
        left: value("left", 72),
        header: value("header", 36),
        footer: value("footer", 36),
      },
      blocks,
      header: previous?.header,
      footer: previous?.footer,
      firstHeader: previous?.firstHeader,
      firstFooter: previous?.firstFooter,
      titlePage: on(child(props, "titlePg")) ?? false,
      newPage: child(props, "type")?.attrs.val !== "continuous",
      pageStart: number(child(props, "pgNumType")?.attrs.start),
    };
    for (const reference of [...children(props, "headerReference"), ...children(props, "footerReference")]) {
      const rel = reference.attrs.id ? this.rels.get(reference.attrs.id) : undefined;
      if (!rel || rel.external) continue;
      const type = reference.attrs.type ?? "default";
      if (type === "even") continue;
      const header = reference.name === "headerReference";
      const content = new PartReader(this.pkg, rel.target).blocks(child(this.pkg.xml(rel.target), header ? "hdr" : "ftr"));
      if (header) section[type === "first" ? "firstHeader" : "header"] = content;
      else section[type === "first" ? "firstFooter" : "footer"] = content;
    }
    return section;
  }
}

function same(a: TextRun, b: TextRun) {
  return (
    a.font.name === b.font.name &&
    a.font.size === b.font.size &&
    a.font.bold === b.font.bold &&
    a.font.italic === b.font.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.color === b.color &&
    a.highlight === b.highlight &&
    a.script === b.script &&
    a.spacing === b.spacing
  );
}

function noteBlocks(pkg: Package, section: Section): Block[] {
  const width = section.width - section.margins.left - section.margins.right;
  const rule: Paragraph = {
    kind: "paragraph",
    runs: [],
    font: pkg.defaultFont(),
    align: "left",
    left: 0,
    right: Math.max(0, width - 144),
    firstLine: 0,
    before: 18,
    after: 6,
    line: { rule: "exact", value: 1 },
    tabs: [],
    borders: { top: { width: 0.5, color: "000000", style: "solid", space: 0 } },
    keepNext: true,
  };
  const blocks: Block[] = [rule];
  for (const note of [...pkg.notes]) {
    const source = pkg.noteSource(note.kind);
    if (source) new PartReader(pkg, source.part, note.label).blocks(source.nodes.get(note.id), emptyContext, blocks);
  }
  return blocks;
}

export function readDocx(bytes: Uint8Array): DocxDocument {
  const entries = unzipSync(bytes);
  const rootRels = parseXml(strFromU8(entries["_rels/.rels"] ?? new Uint8Array()));
  const officeDocument = children(child(rootRels, "Relationships"), "Relationship").find((rel) => rel.attrs.Type?.endsWith("/officeDocument"));
  const main = officeDocument?.attrs.Target ? resolvePart("", officeDocument.attrs.Target) : "word/document.xml";
  if (!entries[main]) throw new Error("Not a Word document");
  const pkg = new Package(entries, main);
  const reader = new PartReader(pkg, main);
  const body = path(pkg.xml(main), "document", "body");
  const sections: Section[] = [];
  const close = (props: XmlNode | undefined, blocks: Block[]) => {
    sections.push(reader.section(props, blocks, sections[sections.length - 1]));
    return [];
  };
  const rest = reader.blocks(body, emptyContext, [], (props, blocks) => close(props, blocks));
  close(child(body, "sectPr"), rest);
  const merged: Section[] = [];
  for (const section of sections) {
    const previous = merged[merged.length - 1];
    if (previous && !section.newPage && previous.width === section.width && previous.height === section.height) previous.blocks.push(...section.blocks);
    else merged.push(section);
  }
  const last = merged[merged.length - 1];
  if (pkg.notes.length > 0) last.blocks.push(...noteBlocks(pkg, last));
  const title = textOf(path(pkg.xml("docProps/core.xml"), "coreProperties", "title") ?? { name: "", attrs: {}, children: [], text: "" }).trim();
  return { title, size: pkg.defaultFont().size, tab: pkg.tab, sections: merged.filter((section, index) => index === 0 || section.blocks.length > 0) };
}
