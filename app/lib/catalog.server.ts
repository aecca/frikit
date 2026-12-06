import { byLang, langs, toolPath, type Lang, type Localized } from "./paths";
import { normalize } from "./search";
import { categories, inputsOf, type Category, type SearchableTool, type ToolCard, type ToolInfo } from "./types";

const modules = import.meta.glob<{ tool: ToolInfo }>("../tools/*/tool.ts", { eager: true });

export const toolOrder = [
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
  "word-counter",
  "image-to-text",
  "case-converter",
  "text-cleaner",
  "sort-lines",
  "text-diff",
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
  "csv-json",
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

export const tools = Object.values(modules)
  .map((module) => module.tool)
  .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));

export type CatalogGroup = { category: Category; tools: SearchableTool[] };

export function findTool(lang: Lang, slug: string | undefined) {
  return tools.find((tool) => tool.slug[lang] === slug);
}

export function toolAlternates(tool: ToolInfo): Localized<string> {
  return byLang((lang) => toolPath(lang, tool.slug[lang]));
}

function card(tool: ToolInfo, lang: Lang): ToolCard {
  return {
    id: tool.id,
    icon: tool.icon,
    href: toolPath(lang, tool.slug[lang]),
    name: tool.name[lang],
    description: tool.description[lang],
  };
}

function searchable(tool: ToolInfo, lang: Lang): SearchableTool {
  const words = [tool.description[lang], ...langs.flatMap((other) => [tool.name[other], ...tool.keywords[other]])];
  return { ...card(tool, lang), search: normalize(words.join(" ")), inputs: inputsOf(tool.input) };
}

export function catalog(lang: Lang): CatalogGroup[] {
  return categories
    .map((category) => ({
      category,
      tools: tools
        .filter((tool) => tool.category === category)
        .map((tool) => searchable(tool, lang)),
    }))
    .filter((group) => group.tools.length > 0);
}

export function relatedTools(tool: ToolInfo, lang: Lang, count = 6) {
  const others = tools.filter((other) => other.id !== tool.id);
  const sameCategory = others.filter((other) => other.category === tool.category);
  const rest = others.filter((other) => other.category !== tool.category);
  return [...sameCategory, ...rest].slice(0, count).map((other) => card(other, lang));
}

export function nextTools(tool: ToolInfo, lang: Lang, count = 6) {
  const output = tool.output;
  if (!output) return [];
  return tools
    .filter((other) => other.id !== tool.id && inputsOf(other.input).includes(output))
    .slice(0, count)
    .map((other) => card(other, lang));
}
