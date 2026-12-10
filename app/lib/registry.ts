import type { FileKind } from "./file-kinds";
import { byLang, toolPath, type Lang, type Localized } from "./paths";
import { categories, inputsOf, type Category, type ToolId, type ToolInfo } from "./types";

const modules = import.meta.glob<ToolInfo>("../tools/*/tool.ts", { eager: true, import: "tool" });

export const toolOrder = [
  "pdf-editor",
  "pdf-word",
  "pdf-to-excel",
  "excel-to-pdf",
  "pdf-ocr",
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
  "image-merge",
  "image-palette",
  "svg-converter",
  "id-photo",
  "image-upscale",
  "image-watermark",
  "image-rotate",
  "image-metadata",
  "video-compress",
  "video-to-mp3",
  "audio-transcribe",
  "subtitle-editor",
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
  "data-classifier",
  "map-viewer",
  "zip-files",
  "data-converter",
  "sql-formatter",
  "csv-json",
  "scientific-calculator",
  "percentage",
  "vat-calculator",
  "currency-converter",
  "loan-calculator",
  "minimum-payment-calculator",
  "salary-calculator",
  "gratification-calculator",
  "aguinaldo-calculator",
  "cts-calculator",
  "vacation-calculator",
  "settlement-calculator",
  "finiquito-calculator",
  "dismissal-calculator",
  "termination-calculator",
  "thirteenth-salary-calculator",
  "brazil-vacation-calculator",
  "colombia-settlement-calculator",
  "chile-finiquito-calculator",
  "ecuador-bonus-calculator",
  "ecuador-settlement-calculator",
  "fee-receipt-calculator",
  "sunat-due-dates",
  "margin-calculator",
  "compound-interest",
  "math-grapher",
  "equation-solver",
  "stats-calculator",
  "world-clock",
  "rule-of-three",
  "business-days",
  "public-holidays",
  "unit-converter",
  "roman-numerals",
  "invoice-generator",
  "cv-builder",
  "invoice-xml",
  "ready-to-submit",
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
  "whatsapp-link",
  "email-signature",
  "pomodoro-timer",
  "qr-scanner",
  "barcode-generator",
  "password-generator",
  "json-formatter",
  "sql-playground",
  "diagram-editor",
  "seo-preview",
  "site-inspector",
  "schema-robots",
  "base64",
  "jwt-decoder",
  "url-encoder",
  "regex-tester",
  "hash-generator",
  "uuid-generator",
  "timestamp-converter",
  "color-converter",
  "favicon-generator",
  "seo-checker",
  "sitemap-generator",
  "utm-builder",
  "keyword-density",
  "slug-generator",
  "hreflang-generator",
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

const workflowSuggestions: Partial<Record<ToolId, ToolId[]>> = {
  "pdf-merge": ["pdf-compress", "pdf-organize", "pdf-sign", "pdf-page-numbers", "pdf-protect", "pdf-editor"],
  "pdf-editor": ["pdf-compress", "pdf-sign", "pdf-protect", "pdf-word", "pdf-ocr", "pdf-compare"],
  "pdf-word": ["pdf-to-excel", "excel-to-pdf", "pdf-editor", "pdf-ocr", "pdf-compress", "pdf-sign", "pdf-to-text"],
  "pdf-to-excel": ["table-viewer", "excel-to-pdf", "pdf-word", "pdf-ocr", "pdf-to-text", "csv-json", "pdf-editor"],
  "excel-to-pdf": ["table-viewer", "pdf-merge", "pdf-compress", "pdf-sign", "pdf-protect", "pdf-to-excel"],
  "pdf-ocr": ["pdf-word", "pdf-to-excel", "pdf-editor", "pdf-compress", "pdf-to-text", "image-to-text"],
  "pdf-split": ["pdf-merge", "pdf-compress", "pdf-organize", "pdf-to-images", "pdf-rotate", "pdf-editor"],
  "pdf-compress": ["pdf-protect", "pdf-sign", "pdf-merge", "pdf-editor", "pdf-to-images", "pdf-split"],
  "images-to-pdf": ["pdf-compress", "pdf-merge", "pdf-page-numbers", "pdf-protect", "pdf-editor", "pdf-sign"],
  "invoice-generator": ["pdf-sign", "pdf-protect", "pdf-compress", "invoice-xml", "number-to-words", "vat-calculator"],
  "remove-background": ["image-compress", "image-resize", "image-crop", "image-merge", "id-photo", "image-upscale"],
  "image-compress": ["image-resize", "image-convert", "image-crop", "images-to-pdf", "image-metadata", "remove-background"],
  "image-palette": ["color-converter", "svg-converter", "favicon-generator", "image-compress", "image-crop", "remove-background"],
  "svg-converter": ["image-compress", "favicon-generator", "image-resize", "image-palette", "image-convert", "image-merge"],
  "video-to-mp3": ["audio-transcribe", "audio-denoise", "audio-trim", "audio-convert", "audio-merge", "video-compress"],
  "video-compress": ["video-trim", "video-convert", "video-to-gif", "video-mute", "video-to-mp3", "audio-transcribe"],
  "audio-transcribe": ["audio-denoise", "audio-trim", "video-to-mp3", "text-cleaner", "word-counter", "markdown-latex"],
  "sql-formatter": ["sql-playground", "diagram-editor", "data-converter", "csv-json", "table-viewer", "json-formatter"],
  "sql-playground": ["sql-formatter", "diagram-editor", "table-viewer", "data-classifier", "csv-json", "json-formatter"],
  "data-converter": ["json-formatter", "csv-json", "sql-formatter", "table-viewer", "base64", "text-diff"],
  "data-classifier": ["table-viewer", "sql-playground", "csv-json", "pdf-to-excel", "zip-files", "data-converter"],
  "map-viewer": ["json-formatter", "table-viewer", "csv-json", "svg-converter", "data-converter", "zip-files"],
  "diagram-editor": ["svg-converter", "sql-playground", "sql-formatter", "markdown-latex", "image-convert", "images-to-pdf"],
  "seo-preview": ["schema-robots", "favicon-generator", "image-resize", "image-compress", "url-encoder", "word-counter"],
  "schema-robots": ["seo-preview", "json-formatter", "data-converter", "favicon-generator", "url-encoder", "regex-tester"],
  "currency-converter": ["loan-calculator", "compound-interest", "vat-calculator", "percentage", "invoice-generator", "data-classifier"],
  "loan-calculator": ["compound-interest", "currency-converter", "percentage", "vat-calculator", "business-days", "table-viewer"],
  "compound-interest": ["loan-calculator", "currency-converter", "percentage", "stats-calculator", "math-grapher", "table-viewer"],
  "scientific-calculator": ["math-grapher", "equation-solver", "stats-calculator", "unit-converter", "percentage", "rule-of-three"],
  "math-grapher": ["scientific-calculator", "equation-solver", "stats-calculator", "percentage", "unit-converter", "markdown-latex", "compound-interest"],
  "equation-solver": ["math-grapher", "scientific-calculator", "stats-calculator", "rule-of-three", "percentage", "markdown-latex", "unit-converter"],
  "stats-calculator": ["math-grapher", "scientific-calculator", "equation-solver", "data-classifier", "table-viewer", "sql-playground", "percentage"],
  "salary-calculator": ["gratification-calculator", "cts-calculator", "fee-receipt-calculator", "aguinaldo-calculator", "vacation-calculator", "finiquito-calculator", "dismissal-calculator", "thirteenth-salary-calculator", "brazil-vacation-calculator", "termination-calculator", "colombia-settlement-calculator", "chile-finiquito-calculator", "ecuador-bonus-calculator", "ecuador-settlement-calculator", "loan-calculator", "currency-converter", "compound-interest", "vat-calculator", "percentage", "business-days"],
  "gratification-calculator": ["cts-calculator", "salary-calculator", "fee-receipt-calculator", "public-holidays", "business-days", "percentage"],
  "aguinaldo-calculator": ["vacation-calculator", "dismissal-calculator", "finiquito-calculator", "salary-calculator", "public-holidays", "business-days", "currency-converter", "percentage"],
  "cts-calculator": ["gratification-calculator", "salary-calculator", "fee-receipt-calculator", "public-holidays", "business-days", "percentage"],
  "vacation-calculator": ["aguinaldo-calculator", "dismissal-calculator", "finiquito-calculator", "salary-calculator", "public-holidays", "business-days", "currency-converter", "percentage"],
  "minimum-payment-calculator": ["loan-calculator", "compound-interest", "salary-calculator", "currency-converter", "percentage", "business-days"],
  "finiquito-calculator": ["aguinaldo-calculator", "vacation-calculator", "salary-calculator", "business-days", "public-holidays", "loan-calculator", "currency-converter", "percentage"],
  "termination-calculator": ["thirteenth-salary-calculator", "brazil-vacation-calculator", "salary-calculator", "business-days", "public-holidays", "loan-calculator", "currency-converter", "percentage"],
  "colombia-settlement-calculator": ["salary-calculator", "business-days", "public-holidays", "loan-calculator", "currency-converter", "percentage"],
  "chile-finiquito-calculator": ["salary-calculator", "business-days", "public-holidays", "loan-calculator", "currency-converter", "percentage"],
  "ecuador-bonus-calculator": ["ecuador-settlement-calculator", "salary-calculator", "public-holidays", "business-days", "cedula-ec", "percentage"],
  "ecuador-settlement-calculator": ["ecuador-bonus-calculator", "salary-calculator", "public-holidays", "business-days", "cedula-ec", "loan-calculator", "percentage"],
  "dismissal-calculator": ["aguinaldo-calculator", "vacation-calculator", "salary-calculator", "business-days", "public-holidays", "currency-converter", "loan-calculator", "percentage"],
  "settlement-calculator": ["cts-calculator", "gratification-calculator", "salary-calculator", "fee-receipt-calculator", "business-days", "public-holidays"],
  "sunat-due-dates": ["invoice-xml", "fee-receipt-calculator", "ruc", "public-holidays", "business-days", "invoice-generator"],
  "ready-to-submit": ["pdf-compress", "pdf-merge", "images-to-pdf", "id-photo", "image-compress", "pdf-sign"],
  "fee-receipt-calculator": ["invoice-generator", "ruc", "vat-calculator", "salary-calculator", "number-to-words", "currency-converter"],
  "margin-calculator": ["vat-calculator", "percentage", "currency-converter", "invoice-generator", "compound-interest", "loan-calculator"],
  "cv-builder": ["pdf-compress", "pdf-editor", "pdf-sign", "pdf-word", "id-photo", "email-signature"],
  "email-signature": ["whatsapp-link", "qr-code", "url-encoder", "seo-preview", "cv-builder", "favicon-generator"],
  "site-inspector": ["seo-preview", "schema-robots", "url-encoder", "json-formatter", "favicon-generator", "email-signature"],
  "public-holidays": ["business-days", "world-clock", "pomodoro-timer", "salary-calculator"],
  "world-clock": ["timestamp-converter", "business-days", "pomodoro-timer", "currency-converter", "unit-converter", "email-signature"],
  "pomodoro-timer": ["world-clock", "business-days", "word-counter", "markdown-latex", "voice-recorder", "screen-recorder"],
  "subtitle-editor": ["audio-transcribe", "video-compress", "video-trim", "text-cleaner", "word-counter", "text-diff"],
  "whatsapp-link": ["qr-code", "email-signature", "qr-scanner", "url-encoder", "barcode-generator", "invoice-generator"],
  "seo-checker": ["seo-preview", "schema-robots", "keyword-density", "hreflang-generator", "sitemap-generator", "site-inspector"],
  "sitemap-generator": ["seo-checker", "schema-robots", "hreflang-generator", "slug-generator", "seo-preview", "url-encoder"],
  "utm-builder": ["qr-code", "url-encoder", "whatsapp-link", "email-signature", "slug-generator", "seo-checker"],
  "keyword-density": ["seo-checker", "word-counter", "seo-preview", "text-cleaner", "slug-generator", "case-converter"],
  "slug-generator": ["sitemap-generator", "utm-builder", "case-converter", "url-encoder", "seo-checker", "text-cleaner"],
  "hreflang-generator": ["sitemap-generator", "seo-checker", "schema-robots", "slug-generator", "url-encoder", "seo-preview"],
  "thirteenth-salary-calculator": ["brazil-vacation-calculator", "termination-calculator", "salary-calculator", "business-days", "public-holidays", "percentage"],
  "brazil-vacation-calculator": ["thirteenth-salary-calculator", "termination-calculator", "salary-calculator", "business-days", "public-holidays", "percentage"],
};

export function relatedTools(tool: ToolInfo): ToolInfo[] {
  const suggested = (workflowSuggestions[tool.id] ?? []).flatMap((id) => byId.get(id) ?? []);
  const group = groups.find((item) => item.category === tool.category)?.tools ?? [];
  return [...new Set([...suggested, ...group])].filter((other) => other.id !== tool.id);
}

export type ToolGroup = { category: Category; tools: ToolInfo[] };

export const groups: ToolGroup[] = categories
  .map((category) => ({ category, tools: tools.filter((tool) => tool.category === category) }))
  .filter((group) => group.tools.length > 0);
