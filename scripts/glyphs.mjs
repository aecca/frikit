import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const list = join(root, "scripts/glyphs.json");
const target = join(root, "app/lib/glyphs.ts");
const hugeicons = createRequire(import.meta.url)("@hugeicons/core-free-icons");
const usage = "Usage: node scripts/glyphs.mjs [tool|ui] <key>=<HugeiconsName>...";

const known = new Set(["key", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "width", "height", "x1", "y1", "x2", "y2", "points", "transform", "stroke", "strokeWidth", "strokeLinecap", "strokeLinejoin", "fill", "fillRule", "clipRule"]);

const num = (value) => String(+value.toFixed(4));

const arity = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function round(name, d) {
  let out = "";
  let command = "";
  let count = 0;
  let i = 0;
  while (i < d.length) {
    const char = d[i];
    if (/[\s,]/.test(char)) {
      i += 1;
      continue;
    }
    if (/[A-Za-z]/.test(char)) {
      out += char;
      command = char.toUpperCase();
      count = 0;
      i += 1;
      continue;
    }
    const size = arity[command];
    const slot = size ? count % size : -1;
    const token = command === "A" && (slot === 3 || slot === 4) ? char : /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(d.slice(i))?.[0];
    if (!size || !token) throw new Error(`${name}: bad path data near "${d.slice(i, i + 12)}"`);
    const value = String(+Number(token).toFixed(2));
    out += /[A-Za-z]$/.test(out) || value.startsWith("-") ? value : ` ${value}`;
    i += token.length;
    count += 1;
  }
  return out;
}

const ellipse = (cx, cy, rx, ry) =>
  `M${num(cx - rx)} ${num(cy)}a${num(rx)} ${num(ry)} 0 1 0 ${num(2 * rx)} 0a${num(rx)} ${num(ry)} 0 1 0 ${num(-2 * rx)} 0Z`;

function rect(x, y, width, height, rx, ry) {
  if (!rx && !ry) return `M${num(x)} ${num(y)}h${num(width)}v${num(height)}h${num(-width)}Z`;
  const a = Math.min(rx || ry, width / 2);
  const b = Math.min(ry || rx, height / 2);
  const arc = (dx, dy) => `a${num(a)} ${num(b)} 0 0 1 ${num(dx)} ${num(dy)}`;
  return `M${num(x + a)} ${num(y)}h${num(width - 2 * a)}${arc(a, b)}v${num(height - 2 * b)}${arc(-a, b)}h${num(2 * a - width)}${arc(-a, -b)}v${num(2 * b - height)}${arc(a, -b)}Z`;
}

function centre(name, attrs) {
  const point = [Number(attrs.cx ?? 0), Number(attrs.cy ?? 0)];
  if (!attrs.transform) return point;
  const m = attrs.transform.match(/^matrix\(([^)]+)\)$/)?.[1].split(/[\s,]+/).map(Number);
  if (!m || m[1] || m[2] || Math.abs(m[0]) !== 1 || Math.abs(m[3]) !== 1) throw new Error(`${name}: transform ${attrs.transform}`);
  return [m[0] * point[0] + m[4], m[3] * point[1] + m[5]];
}

function outline(name, tag, attrs) {
  if (attrs.transform && tag !== "circle" && tag !== "ellipse") throw new Error(`${name}: transform on <${tag}>`);
  const n = (key) => Number(attrs[key] ?? 0);
  if (tag === "path") return attrs.d.trim().replace(/^m/, "M");
  if (tag === "circle") return ellipse(...centre(name, attrs), n("r"), n("r"));
  if (tag === "ellipse") return ellipse(...centre(name, attrs), n("rx"), n("ry"));
  if (tag === "rect") return rect(n("x"), n("y"), n("width"), n("height"), n("rx"), n("ry"));
  if (tag === "line") return `M${attrs.x1} ${attrs.y1}L${attrs.x2} ${attrs.y2}`;
  if (tag === "polyline" || tag === "polygon") return `M${attrs.points.trim()}${tag === "polygon" ? "Z" : ""}`;
  throw new Error(`${name}: <${tag}>`);
}

function paint(name, attrs) {
  const stroked = attrs.stroke === "currentColor";
  const filled = attrs.fill === "currentColor";
  if (!stroked && !filled) throw new Error(`${name}: no stroke or fill`);
  if (stroked && attrs.strokeWidth !== "1.5") throw new Error(`${name}: strokeWidth ${attrs.strokeWidth}`);
  const style = {};
  if (filled) style.fill = "currentColor";
  if (filled && attrs.fillRule) style.fillRule = attrs.fillRule;
  if (!stroked) style.stroke = "none";
  if (stroked && attrs.strokeLinecap !== "round") style.strokeLinecap = attrs.strokeLinecap ?? "butt";
  if (stroked && attrs.strokeLinejoin !== "round") style.strokeLinejoin = attrs.strokeLinejoin ?? "miter";
  return style;
}

function paths(name) {
  const elements = hugeicons[name];
  if (!Array.isArray(elements)) throw new Error(`${name} is not in @hugeicons/core-free-icons`);
  const groups = new Map();
  for (const [tag, attrs] of elements) {
    const unknown = Object.keys(attrs).filter((key) => !known.has(key));
    if (unknown.length) throw new Error(`${name}: ${unknown.join(", ")}`);
    const style = paint(name, attrs);
    const key = JSON.stringify(style);
    const group = groups.get(key) ?? { d: "", ...style };
    group.d += outline(name, tag, attrs);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, d: round(name, group.d) }));
}

function glyph(key, source) {
  const list = Array.isArray(source) ? [{ d: round(key, source.join("")) }] : paths(source);
  if (key.endsWith("-bold")) return list.map((path) => (path.stroke === "none" ? path : { ...path, strokeWidth: 2 }));
  if (key.endsWith("-fill")) return list.map((path) => ({ ...path, fill: "currentColor" }));
  return list;
}

const literal = (list) => `[${list.map((path) => `{ ${Object.entries(path).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(", ")} }`).join(", ")}]`;
const camel = (name) => name.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase());
const sorted = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const [kind, ...added] = process.argv.slice(2);
if (kind && kind !== "tool" && kind !== "ui") throw new Error(usage);
const names = JSON.parse(readFileSync(list, "utf8"));
for (const entry of added) {
  const [key, name] = entry.split("=");
  if (!key || !name) throw new Error(usage);
  names[kind][key] = name;
}
names.tool = sorted(names.tool);
names.ui = sorted(names.ui);
writeFileSync(list, `${JSON.stringify(names, null, 2)}\n`);

const toolKeys = Object.keys(names.tool);
const output = `export type GlyphPath = {
  readonly d: string;
  readonly fill?: "currentColor";
  readonly fillRule?: "evenodd" | "nonzero";
  readonly stroke?: "none";
  readonly strokeLinecap?: "butt" | "square";
  readonly strokeLinejoin?: "miter" | "bevel";
  readonly strokeWidth?: number;
};

export type Glyph = readonly GlyphPath[];

export type ToolGlyph =
${toolKeys.map((key) => `  | "${key}"`).join("\n")};

export const toolGlyphs: Record<ToolGlyph, Glyph> = {
${toolKeys.map((key) => `  "${key}": ${literal(glyph(key, names.tool[key]))},`).join("\n")}
};

${Object.entries(names.ui).map(([key, value]) => `export const ${camel(key)}: Glyph = ${literal(glyph(key, value))};`).join("\n")}
`;
writeFileSync(target, output);
