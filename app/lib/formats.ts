import { byLang, localPath, type Lang, type Localized } from "./paths";
import type { Category, ToolId } from "./types";

export const formats = ["jpg", "png", "webp", "heic", "svg", "mp4", "mp3", "json", "csv", "qr", "word"] as const;

export type Format = (typeof formats)[number];

export const formatNames: Record<Format, string> = {
  jpg: "JPG",
  png: "PNG",
  webp: "WebP",
  heic: "HEIC",
  svg: "SVG",
  mp4: "MP4",
  mp3: "MP3",
  json: "JSON",
  csv: "CSV",
  qr: "QR",
  word: "Word",
};

export const formatTools: Record<Format, ToolId[]> = {
  jpg: [
    "images-to-pdf",
    "pdf-to-images",
    "image-compress",
    "heic-to-jpg",
    "image-convert",
    "image-resize",
    "image-crop",
    "remove-background",
    "image-upscale",
    "image-metadata",
    "id-photo",
    "image-watermark",
    "photo-blur",
    "image-rotate",
    "image-merge",
    "image-to-text",
  ],
  png: [
    "remove-background",
    "image-convert",
    "image-compress",
    "svg-converter",
    "pdf-to-images",
    "images-to-pdf",
    "image-resize",
    "image-upscale",
    "image-crop",
    "favicon-generator",
    "qr-code",
    "image-merge",
    "image-palette",
  ],
  webp: [
    "image-convert",
    "image-compress",
    "images-to-pdf",
    "image-resize",
    "image-crop",
    "remove-background",
    "image-upscale",
    "image-rotate",
  ],
  heic: [
    "heic-to-jpg",
    "image-convert",
    "images-to-pdf",
    "image-compress",
    "image-resize",
    "image-crop",
    "remove-background",
    "id-photo",
    "image-rotate",
  ],
  svg: ["svg-converter", "diagram-editor", "map-viewer", "favicon-generator", "qr-code", "barcode-generator", "whatsapp-link"],
  mp4: [
    "video-compress",
    "video-to-mp3",
    "video-trim",
    "video-convert",
    "video-to-gif",
    "video-merge",
    "video-mute",
    "audio-transcribe",
    "screen-recorder",
  ],
  mp3: ["video-to-mp3", "audio-convert", "audio-trim", "audio-merge", "audio-transcribe", "audio-denoise", "voice-recorder"],
  json: ["json-formatter", "csv-json", "data-converter", "table-viewer", "jwt-decoder", "map-viewer", "schema-robots"],
  csv: ["table-viewer", "data-classifier", "sql-playground", "pdf-to-excel", "csv-json"],
  qr: ["qr-code", "qr-scanner", "whatsapp-link", "barcode-generator"],
  word: ["pdf-word", "pdf-ocr", "pdf-editor", "pdf-to-text", "markdown-latex", "word-counter"],
};

export const popularTools: ToolId[] = [
  "pdf-merge",
  "pdf-compress",
  "pdf-word",
  "images-to-pdf",
  "remove-background",
  "image-compress",
  "video-to-mp3",
  "qr-code",
];

export const categoryPopular: Record<Category, ToolId[]> = {
  pdf: ["pdf-merge", "pdf-compress", "pdf-word", "pdf-ocr"],
  images: ["remove-background", "image-compress", "heic-to-jpg", "image-resize"],
  media: ["video-to-mp3", "video-compress", "audio-transcribe", "video-trim"],
  text: ["word-counter", "image-to-text", "case-converter", "text-diff"],
  data: ["table-viewer", "data-classifier", "map-viewer", "csv-json"],
  calculators: ["currency-converter", "loan-calculator", "vat-calculator", "math-grapher"],
  documents: ["invoice-generator", "number-to-words", "curp", "ruc"],
  generators: ["qr-code", "password-generator", "whatsapp-link", "barcode-generator"],
  dev: ["json-formatter", "sql-playground", "diagram-editor", "seo-preview"],
};

export const popularCount = 4;

export function formatPath(lang: Lang, format: Format) {
  return localPath(lang, format);
}

export function formatAlternates(format: Format): Localized<string> {
  return byLang((lang) => formatPath(lang, format));
}

export function isFormat(value: string | undefined): value is Format {
  return formats.some((format) => format === value);
}

export function formatFromPath(pathname: string): Format | undefined {
  const last = pathname.replace(/\.data$/, "").replace(/\/+$/, "").split("/").pop();
  return isFormat(last) ? last : undefined;
}
