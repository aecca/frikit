import { fitCanvas } from "~/lib/canvas-size";
import { encodeCanvas, type ImageFormat, imageFormats, UnsupportedFormatError } from "~/lib/image";

export type SvgRasterFormat = ImageFormat;
export type ViewBox = { x: number; y: number; width: number; height: number };
export type SvgSize = { width: number; height: number; viewBox: ViewBox | null; declared: boolean };
export type RootAttributes = { width: string | null; height: string | null; viewBox: string | null; fontSize: string | null };

export const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
  <rect x="12" y="12" width="216" height="136" rx="24" fill="#18181b" />
  <circle cx="84" cy="80" r="36" fill="#f97316" />
  <rect x="132" y="48" width="64" height="64" rx="14" fill="#38bdf8" />
</svg>`;

const svgNs = "http://www.w3.org/2000/svg";
const xlinkNs = "http://www.w3.org/1999/xlink";
const xmlnsNs = "http://www.w3.org/2000/xmlns/";
const fallbackSize = { width: 300, height: 150 };
const unitPx: Record<string, number> = { "": 1, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16 };
const lengthPattern = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(px|in|cm|mm|pt|pc|em|%)?$/i;
const numberPattern = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const plainNumber = /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\s*$/;
const zeroLength = /^\s*[+-]?(?:0+(?:\.0*)?|\.0+)(?:px)?\s*$/;
const pathArguments: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

const editorNamespaces = new Set([
  "http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd",
  "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd",
  "http://www.inkscape.org/namespaces/inkscape",
  "http://www.bohemiancoding.com/sketch/ns",
  "http://ns.adobe.com/AdobeIllustrator/10.0/",
  "http://ns.adobe.com/Graphs/1.0/",
  "http://ns.adobe.com/AdobeSVGViewerExtensions/3.0/",
  "http://ns.adobe.com/Variables/1.0/",
  "http://ns.adobe.com/SaveForWeb/1.0/",
  "http://ns.adobe.com/Extensibility/1.0/",
  "http://ns.adobe.com/Flows/1.0/",
  "http://ns.adobe.com/ImageReplacement/1.0/",
  "http://ns.adobe.com/GenericCustomNamespace/1.0/",
  "http://ns.adobe.com/XPath/1.0/",
  "http://schemas.microsoft.com/visio/2003/SVGExtensions/",
  "http://taptrix.com/vectorillustrator/svg_extensions",
  "http://www.figma.com/figma/ns",
  "http://purl.org/dc/elements/1.1/",
  "http://creativecommons.org/ns#",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  "http://www.serif.com/",
  "http://www.vector.evaxdesign.sk",
]);

const untouched = new Set(["text", "title", "desc", "style", "script", "foreignObject"]);
const ownSpace = new Set(["defs", "symbol", "pattern", "marker", "clipPath", "mask", "svg"]);
const geometry: Record<string, readonly string[]> = {
  path: ["d"],
  polygon: ["points"],
  polyline: ["points"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
};
const zeroDefaults: Record<string, readonly string[]> = {
  rect: ["x", "y"],
  image: ["x", "y"],
  use: ["x", "y"],
  circle: ["cx", "cy"],
  ellipse: ["cx", "cy"],
  line: ["x1", "y1", "x2", "y2"],
};
const inheritedDefaults: Record<string, readonly string[]> = {
  fill: ["black", "#000", "#000000"],
  "fill-opacity": ["1"],
  "fill-rule": ["nonzero"],
  "clip-rule": ["nonzero"],
  stroke: ["none"],
  "stroke-width": ["1"],
  "stroke-opacity": ["1"],
  "stroke-dasharray": ["none"],
  "stroke-dashoffset": ["0"],
  "stroke-linecap": ["butt"],
  "stroke-linejoin": ["miter"],
  "stroke-miterlimit": ["4"],
  visibility: ["visible"],
};

export function parseViewBox(value: string | null): ViewBox | null {
  if (!value) return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part)) || parts[2] <= 0 || parts[3] <= 0) return null;
  return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
}

export function parseLength(value: string | null, fontSize = 16): number | null {
  const match = value?.trim().match(lengthPattern);
  if (!match) return null;
  const unit = (match[2] ?? "").toLowerCase();
  if (unit === "%") return null;
  const pixels = Number(match[1]) * (unit === "em" ? fontSize : unitPx[unit]);
  return Number.isFinite(pixels) && pixels > 0 ? pixels : null;
}

export function svgSize(attributes: RootAttributes): SvgSize {
  const fontSize = parseLength(attributes.fontSize) ?? 16;
  const viewBox = parseViewBox(attributes.viewBox);
  const width = parseLength(attributes.width, fontSize);
  const height = parseLength(attributes.height, fontSize);
  if (width && height) return { width, height, viewBox, declared: true };
  if (viewBox) {
    const ratio = viewBox.width / viewBox.height;
    if (width) return { width, height: width / ratio, viewBox, declared: true };
    if (height) return { width: height * ratio, height, viewBox, declared: true };
    return { width: viewBox.width, height: viewBox.height, viewBox, declared: true };
  }
  return { width: width ?? fallbackSize.width, height: height ?? fallbackSize.height, viewBox: null, declared: false };
}

export function exportSize(size: SvgSize, scale: number) {
  const fit = fitCanvas(size.width * scale, size.height * scale);
  return {
    width: fit.width,
    height: fit.height,
    reduced: fit.reduced,
    full: { width: Math.round(size.width * scale), height: Math.round(size.height * scale) },
  };
}

export function withNamespaces(markup: string) {
  return markup.replace(/<svg\b([^>]*)>/i, (tag, attributes: string) => {
    let extra = "";
    if (!/\sxmlns\s*=/.test(attributes)) extra += ` xmlns="${svgNs}"`;
    if (!/\sxmlns:xlink\s*=/.test(attributes) && /\sxlink:[a-z]+\s*=/i.test(markup)) extra += ` xmlns:xlink="${xlinkNs}"`;
    return extra ? `<svg${extra}${attributes}>` : tag;
  });
}

export function decimalsFor(side: number, magnification = 1) {
  const base = Math.ceil(Math.log10((65_536 * Math.max(1, magnification)) / Math.max(side, 1e-9)));
  return Math.min(10, Math.max(0, base));
}

export function shortNumber(value: number, decimals: number) {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return "0";
  return String(rounded).replace(/^(-?)0\./, "$1.");
}

function joinNumbers(values: string[]) {
  return values.join(" ").replace(/ -/g, "-");
}

export function roundPathData(data: string, decimals: number): string | null {
  const parts: string[] = [];
  let at = 0;
  const skip = (comma: boolean) => {
    while (at < data.length && /\s/.test(data[at])) at += 1;
    if (comma && data[at] === ",") {
      at += 1;
      while (at < data.length && /\s/.test(data[at])) at += 1;
    }
  };
  const readNumber = () => {
    numberPattern.lastIndex = at;
    const match = numberPattern.exec(data);
    if (!match) return null;
    at += match[0].length;
    return shortNumber(Number(match[0]), decimals);
  };
  const startsNumber = () => /[\d.+-]/.test(data[at] ?? "");

  skip(false);
  if (at === data.length) return null;
  while (at < data.length) {
    const command = data[at];
    const upper = command.toUpperCase();
    const count = pathArguments[upper];
    if (count === undefined || (parts.length === 0 && upper !== "M")) return null;
    at += 1;
    skip(false);
    if (count === 0) {
      parts.push(command);
      continue;
    }
    const values: string[] = [];
    let groups = 0;
    while (startsNumber()) {
      for (let index = 0; index < count; index += 1) {
        if (index > 0) skip(true);
        if (upper === "A" && (index === 3 || index === 4)) {
          const flag = data[at];
          if (flag !== "0" && flag !== "1") return null;
          values.push(flag);
          at += 1;
          continue;
        }
        const value = readNumber();
        if (value === null) return null;
        values.push(value);
      }
      groups += 1;
      skip(true);
    }
    if (groups === 0) return null;
    parts.push(`${command}${joinNumbers(values)}`);
  }
  return parts.join("");
}

export function roundNumberList(list: string, decimals: number): string | null {
  const items = list.trim().split(/\s*,\s*|\s+/);
  if (items.length === 0 || items.length % 2 !== 0 || items.some((item) => !plainNumber.test(item))) return null;
  return joinNumbers(items.map((item) => shortNumber(Number(item), decimals)));
}

export function roundLength(value: string, decimals: number): string | null {
  if (!plainNumber.test(value)) return null;
  return shortNumber(Number(value), decimals);
}

export function transformScale(value: string): number | null {
  const pattern = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/y;
  let a = 1;
  let b = 0;
  let c = 0;
  let d = 1;
  let at = 0;
  const text = value.trim();
  while (at < text.length) {
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (!match) return null;
    at = pattern.lastIndex;
    const args = match[2].trim() ? match[2].trim().split(/\s*,\s*|\s+/).map(Number) : [];
    if (args.some((arg) => !Number.isFinite(arg))) return null;
    let m: [number, number, number, number];
    if (match[1] === "matrix") {
      if (args.length !== 6) return null;
      m = [args[0], args[1], args[2], args[3]];
    } else if (match[1] === "translate") {
      if (args.length < 1 || args.length > 2) return null;
      m = [1, 0, 0, 1];
    } else if (match[1] === "scale") {
      if (args.length < 1 || args.length > 2) return null;
      m = [args[0], 0, 0, args[1] ?? args[0]];
    } else if (match[1] === "rotate") {
      if (args.length !== 1 && args.length !== 3) return null;
      const angle = (args[0] * Math.PI) / 180;
      m = [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle)];
    } else {
      if (args.length !== 1) return null;
      const t = Math.tan((args[0] * Math.PI) / 180);
      m = match[1] === "skewX" ? [1, 0, t, 1] : [1, t, 0, 1];
    }
    [a, b, c, d] = [a * m[0] + c * m[1], b * m[0] + d * m[1], a * m[2] + c * m[3], b * m[2] + d * m[3]];
  }
  const sum = a * a + b * b + c * c + d * d;
  const determinant = a * d - b * c;
  return Math.sqrt((sum + Math.sqrt(Math.max(0, sum * sum - 4 * determinant * determinant))) / 2);
}

function styleProperties(element: Element) {
  const style = element.getAttribute("style");
  if (!style) return [];
  return style
    .split(";")
    .map((declaration) => declaration.split(":")[0]?.trim().toLowerCase())
    .filter((name): name is string => Boolean(name));
}

export function parseSvg(markup: string): XMLDocument | null {
  for (const candidate of [markup, withNamespaces(markup)]) {
    const doc = new DOMParser().parseFromString(candidate, "image/svg+xml");
    const root = doc.documentElement;
    if (root?.namespaceURI === svgNs && root.localName === "svg" && doc.getElementsByTagName("parsererror").length === 0) return doc;
  }
  return null;
}

export function rootAttributes(doc: XMLDocument): RootAttributes {
  const root = doc.documentElement;
  return {
    width: root.getAttribute("width"),
    height: root.getAttribute("height"),
    viewBox: root.getAttribute("viewBox"),
    fontSize: root.getAttribute("font-size"),
  };
}

export function sizedSvg(doc: XMLDocument, size: SvgSize, width: number, height: number) {
  const root = doc.documentElement.cloneNode(true) as Element;
  if (!size.viewBox) root.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  return new XMLSerializer().serializeToString(root);
}

type Walk = { magnification: number | null; inherited: ReadonlySet<string> };
type Plan = { base: number; defaults: boolean; targets: ReadonlySet<string> };

function hrefTargets(doc: XMLDocument) {
  const targets = new Set<string>();
  for (const element of doc.getElementsByTagName("*")) {
    const href = element.getAttribute("href") ?? element.getAttributeNS(xlinkNs, "href");
    if (href?.startsWith("#")) targets.add(href.slice(1));
  }
  return targets;
}

function isZero(value: string | null) {
  return value !== null && zeroLength.test(value);
}

function removable(element: Element) {
  if (element.namespaceURI !== svgNs || (element.localName !== "g" && element.localName !== "defs")) return false;
  if (element.childNodes.length > 0 || element.hasAttribute("id") || element.hasAttribute("filter")) return false;
  return !styleProperties(element).includes("filter");
}

function magnificationOf(element: Element, inherited: number | null, plan: Plan) {
  const id = element.getAttribute("id");
  if (inherited === null || (id !== null && plan.targets.has(id)) || styleProperties(element).includes("transform")) return null;
  const transform = element.getAttribute("transform");
  if (transform === null) return inherited;
  const scale = transformScale(transform);
  return scale === null ? null : inherited * scale;
}

function inheritedBelow(element: Element, inherited: ReadonlySet<string>) {
  const next = new Set(inherited);
  for (const property of Object.keys(inheritedDefaults)) if (element.hasAttribute(property)) next.add(property);
  for (const property of styleProperties(element)) next.add(property);
  return next;
}

function cleanAttributes(element: Element, inherited: ReadonlySet<string>, magnification: number | null, plan: Plan, root: boolean) {
  for (const attribute of [...element.attributes]) {
    if (attribute.namespaceURI && editorNamespaces.has(attribute.namespaceURI)) element.removeAttributeNode(attribute);
  }
  const name = element.localName;
  if (root) {
    element.removeAttribute("version");
    element.removeAttribute("baseProfile");
    for (const axis of ["x", "y"]) if (isZero(element.getAttribute(axis))) element.removeAttribute(axis);
  }
  element.removeAttribute("enable-background");
  const opacity = element.getAttribute("opacity");
  if (opacity !== null && plainNumber.test(opacity) && Number(opacity) === 1) element.removeAttribute("opacity");
  for (const axis of zeroDefaults[name] ?? []) if (isZero(element.getAttribute(axis))) element.removeAttribute(axis);
  if (plan.defaults) {
    for (const [property, defaults] of Object.entries(inheritedDefaults)) {
      const value = element.getAttribute(property)?.trim().toLowerCase();
      if (value !== undefined && defaults.includes(value) && !inherited.has(property)) element.removeAttribute(property);
    }
  }
  if (magnification === null) return;
  const decimals = decimalsFor(plan.base, magnification);
  for (const attribute of geometry[name] ?? []) {
    const value = element.getAttribute(attribute);
    if (value === null) continue;
    const rounded =
      attribute === "d" ? roundPathData(value, decimals) : attribute === "points" ? roundNumberList(value, decimals) : roundLength(value, decimals);
    if (rounded !== null && rounded.length <= value.length) element.setAttribute(attribute, rounded);
  }
}

function clean(element: Element, walk: Walk, plan: Plan, root: boolean) {
  if (element.namespaceURI !== svgNs || untouched.has(element.localName)) return;
  for (const child of [...element.childNodes]) {
    if (child.nodeType === Node.COMMENT_NODE && !(child as Comment).data.startsWith("!")) child.remove();
    else if (child.nodeType === Node.TEXT_NODE && !(child.textContent ?? "").trim()) child.remove();
    else if (child.nodeType === Node.ELEMENT_NODE) {
      const node = child as Element;
      if (editorNamespaces.has(node.namespaceURI ?? "") || (node.namespaceURI === svgNs && node.localName === "metadata")) node.remove();
    }
  }
  const magnification = magnificationOf(element, walk.magnification, plan);
  cleanAttributes(element, walk.inherited, magnification, plan, root);
  const inner: Walk = {
    magnification: !root && ownSpace.has(element.localName) ? null : magnification,
    inherited: inheritedBelow(element, walk.inherited),
  };
  for (const child of [...element.children]) {
    clean(child, inner, plan, false);
    if (removable(child)) child.remove();
  }
}

function removeUnusedPrefixes(doc: XMLDocument) {
  const all = [...doc.getElementsByTagName("*")];
  const used = new Set<string>();
  for (const element of all) {
    if (element.prefix) used.add(element.prefix);
    for (const attribute of element.attributes) if (attribute.prefix && attribute.prefix !== "xmlns") used.add(attribute.prefix);
  }
  for (const element of all) {
    for (const attribute of [...element.attributes]) {
      if (attribute.namespaceURI === xmlnsNs && attribute.prefix === "xmlns" && !used.has(attribute.localName)) element.removeAttributeNode(attribute);
    }
  }
}

export function optimizeSvg(source: XMLDocument): string | null {
  const doc = source.cloneNode(true) as XMLDocument;
  for (const node of [...doc.childNodes]) if (node.nodeType === Node.DOCUMENT_TYPE_NODE || node.nodeType === Node.COMMENT_NODE) node.remove();
  const root = doc.documentElement;
  const size = svgSize(rootAttributes(doc));
  const styles = [...doc.getElementsByTagNameNS(svgNs, "style")];
  const plan: Plan = {
    base: Math.max(size.viewBox?.width ?? size.width, size.viewBox?.height ?? size.height),
    defaults: styles.length === 0 && doc.getElementsByTagNameNS(svgNs, "use").length === 0,
    targets: hrefTargets(doc),
  };
  const rounding = !styles.some((style) => /transform/i.test(style.textContent ?? ""));
  clean(root, { magnification: rounding ? 1 : null, inherited: new Set() }, plan, true);
  removeUnusedPrefixes(doc);
  const output = new XMLSerializer().serializeToString(doc);
  return parseSvg(output) ? output : null;
}

export async function rasterizeSvg(markup: string, width: number, height: number, format: SvgRasterFormat, background: string | null) {
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(image, 0, 0, width, height);
    try {
      return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? 0.92 : undefined), format };
    } catch (error) {
      if (!(error instanceof UnsupportedFormatError)) throw error;
      return { blob: await encodeCanvas(canvas, "png"), format: "png" as const };
    }
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
