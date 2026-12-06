import type { FileKind } from "./file-kinds";
import { byLang, toolPath, type Lang, type Localized } from "./paths";
import { categories, inputsOf, type Category, type ToolId, type ToolInfo } from "./types";

const modules = import.meta.glob<ToolInfo>("../tools/*/tool.ts", { eager: true, import: "tool" });

export const toolOrder = [
  "pdf-editor",
  "pdf-compare",
  "pdf-merge",
  "pdf-split",
  "pdf-compress",
  "images-to-pdf",
  "pdf-to-images",
  "pdf-organize",
  "pdf-rotate",
  "pdf-sign",
  "pdf-protect",
  "pdf-unlock",
  "pdf-to-text",
  "pdf-watermark",
  "pdf-page-numbers",
  "image-compress",
  "remove-background",
  "image-resize",
  "image-convert",
  "heic-to-jpg",
  "image-crop",
  "photo-blur",
  "id-photo",
  "image-upscale",
  "image-watermark",
  "image-rotate",
  "image-metadata",
  "video-compress",
  "video-to-mp3",
  "audio-transcribe",
  "audio-convert",
  "video-convert",
  "video-trim",
  "video-to-gif",
  "audio-trim",
  "voice-recorder",
  "screen-recorder",
  "video-merge",
  "audio-merge",
  "video-mute",
  "audio-denoise",
  "markdown-latex",
  "word-counter",
  "image-to-text",
  "case-converter",
  "text-cleaner",
  "sort-lines",
  "text-diff",
  "table-viewer",
  "zip-files",
  "csv-json",
  "percentage",
  "vat-calculator",
  "loan-calculator",
  "rule-of-three",
  "business-days",
  "unit-converter",
  "roman-numerals",
  "invoice-xml",
  "number-to-words",
  "ruc",
  "rfc",
  "curp",
  "clabe",
  "cuit",
  "cbu",
  "nit",
  "rut",
  "cedula-ec",
  "ci-uy",
  "cpf",
  "cnpj",
  "qr-code",
  "qr-scanner",
  "barcode-generator",
  "password-generator",
  "json-formatter",
  "base64",
  "jwt-decoder",
  "url-encoder",
  "regex-tester",
  "hash-generator",
  "uuid-generator",
  "timestamp-converter",
  "color-converter",
  "favicon-generator",
];

function rank(tool: ToolInfo) {
  const index = toolOrder.indexOf(tool.id);
  return index === -1 ? toolOrder.length : index;
}

export const tools = Object.values(modules).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));

const byId = new Map(tools.map((tool) => [tool.id, tool]));

export function isToolId(id: string): id is ToolId {
  return byId.has(id as ToolId);
}

export function toolById(id: ToolId) {
  const tool = byId.get(id);
  if (!tool) throw new Error(`Unknown tool ${id}`);
  return tool;
}

export function findTool(lang: Lang, slug: string | undefined) {
  return tools.find((tool) => tool.slug[lang] === slug);
}

export function toolHref(tool: ToolInfo, lang: Lang) {
  return toolPath(lang, tool.slug[lang]);
}

export function toolAlternates(tool: ToolInfo): Localized<string> {
  return byLang((lang) => toolHref(tool, lang));
}

const byInput = new Map<FileKind, ToolInfo[]>();
for (const tool of tools) {
  for (const kind of inputsOf(tool.input)) {
    const list = byInput.get(kind);
    if (list) list.push(tool);
    else byInput.set(kind, [tool]);
  }
}

export function toolsTaking(kind: FileKind) {
  return byInput.get(kind) ?? [];
}

export function nextTools(tool: ToolInfo, count = 6) {
  if (!tool.output) return [];
  return toolsTaking(tool.output)
    .filter((other) => other.id !== tool.id)
    .slice(0, count);
}

export type ToolGroup = { category: Category; tools: ToolInfo[] };

export const groups: ToolGroup[] = categories
  .map((category) => ({ category, tools: tools.filter((tool) => tool.category === category) }))
  .filter((group) => group.tools.length > 0);
