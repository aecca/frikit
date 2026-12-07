import type { DiagramType } from "pele/lazy";
import { encodeCanvas, paint } from "~/lib/image";
import { diagramIn, isSql, longest, sqlToMermaid } from "./source";

type Engine = typeof import("pele/lazy");

export type Source =
  | { from: "mermaid" | "markdown"; code: string; offset: number }
  | { from: "sql"; code: string; tables: number; relations: number };

export type Problem =
  | { kind: "unknown" | "size" | "failed" | "noTables" }
  | { kind: "syntax" | "meaning"; line: number; column: number; snippet: string; detail: string };

export type Drawing = { svg: string; width: number; height: number; type: DiagramType; source: Source };

export type Outcome = { drawing: Drawing } | { problem: Problem; source: Source | null };

export const diagramFont = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const options = {
  responsive: false,
  autoDirection: false,
  idPrefix: "diagram-",
  padding: 16,
  limit: longest,
  links: false,
  images: false,
} as const;

let engine: Promise<Engine> | undefined;

export function loadEngine() {
  engine ??= import("pele/lazy").catch((error: unknown) => {
    engine = undefined;
    throw error;
  });
  return engine;
}

export function sourceOf(text: string): Source | null {
  if (isSql(text)) {
    const converted = sqlToMermaid(text);
    return converted && { from: "sql", ...converted };
  }
  const found = diagramIn(text);
  return { from: found.offset > 0 ? "markdown" : "mermaid", ...found };
}

function hint(message: string, snippet: string) {
  const shown = new Set(snippet.split("\n"));
  return message
    .split("\n")
    .map((line) => line.replace(/^(?:parse|lexical) error on line \d+[.:]\s*/i, ""))
    .filter((line) => line.trim() !== "" && !shown.has(line))
    .join(" ");
}

function problemOf(pele: Engine, error: unknown, source: Source): Problem {
  if (!(error instanceof pele.PeleError)) return { kind: "failed" };
  if (error.code === "unsupported-diagram") return { kind: "unknown" };
  if (error.code === "limit") return { kind: "size" };
  const placed = source.from !== "sql" && error.line > 0;
  return {
    kind: error.code === "syntax" ? "syntax" : "meaning",
    line: placed ? error.line + source.offset : 0,
    column: placed ? error.column : 0,
    snippet: placed ? error.snippet : "",
    detail: hint(error.message, error.snippet),
  };
}

export async function draw(text: string, fontFamily = diagramFont): Promise<Outcome> {
  const source = sourceOf(text);
  if (!source) return { problem: { kind: "noTables" }, source: null };
  let pele: Engine;
  try {
    pele = await loadEngine();
    const type = pele.detectType(source.code);
    if (type && !pele.registered(type)) await pele.load(type);
  } catch {
    return { problem: { kind: "failed" }, source };
  }
  try {
    const result = pele.render(source.code, { ...options, fontFamily });
    return { drawing: { svg: result.svg, width: result.width, height: result.height, type: result.type, source } };
  } catch (error) {
    return { problem: problemOf(pele, error, source), source };
  }
}

const rootTag = /^<svg\b[^>]*>/;

export function standaloneSvg(svg: string, variables: Record<string, string>, background: string | null, size?: { width: number; height: number }) {
  const root = rootTag.exec(svg);
  if (!root) return svg;
  let tag = root[0];
  const declarations = Object.entries(variables)
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  tag = /\bstyle="/.test(tag) ? tag.replace(/\bstyle="/, `style="${declarations};`) : tag.replace(/>$/, ` style="${declarations}">`);
  if (size) {
    tag = tag.replace(/\bwidth="[^"]*"/, `width="${size.width}"`).replace(/\bheight="[^"]*"/, `height="${size.height}"`);
  }
  const box = /\bviewBox="([^"]*)"/.exec(tag)?.[1].trim().split(/[\s,]+/).map(Number);
  const fill =
    background && box?.length === 4 && box.every(Number.isFinite)
      ? `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${background}"/>`
      : "";
  return `${tag}${fill}${svg.slice(root[0].length)}`;
}

export async function pngOf(svg: string, width: number, height: number) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = paint(image, width, height);
    try {
      return await encodeCanvas(canvas, "png");
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function markdownOf(code: string) {
  const fence = /^ {0,3}`{3,}/m.test(code) ? "~~~" : "```";
  return `${fence}mermaid\n${code.trimEnd()}\n${fence}\n`;
}
