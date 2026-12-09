import type { Aliases } from "./aliases";
import type { SizeLimit } from "./intent";
import { byLang, type Lang, type Localized, toolPath } from "./paths";
import type { OptionTool, ToolOptions } from "./tool-options";
import type { ToolId } from "./types";

export type LandingId =
  | "invoice-excel"
  | "pdf-2mb"
  | "pdf-1mb"
  | "pdf-500kb"
  | "image-100kb"
  | "image-50kb"
  | "webp-jpg"
  | "png-jpg"
  | "jpg-png"
  | "pdf-png"
  | "pdf-pages";

type Preset = { [Id in OptionTool]: { tool: Id; preset: ToolOptions<Id> } }[OptionTool];

export type Landing = { id: LandingId; slug: Localized<string>; aliases: Aliases } & ({ tool: ToolId; preset?: undefined } | Preset);

function megabytes(value: number): SizeLimit {
  return { value, unit: "MB", bytes: value * 1_000_000 };
}

function kilobytes(value: number): SizeLimit {
  return { value, unit: "KB", bytes: value * 1_000 };
}

export const landings: Landing[] = [
  {
    id: "invoice-excel",
    tool: "invoice-xml",
    slug: { es: "facturas-xml-a-excel", pt: "faturas-xml-para-excel", en: "invoice-xml-to-excel" },
    aliases: { es: ["xml-a-excel", "cfdi-a-excel"], pt: ["xml-para-excel"], en: ["xml-to-excel", "cfdi-to-excel"] },
  },
  {
    id: "pdf-2mb",
    tool: "pdf-compress",
    preset: { size: megabytes(2) },
    slug: { es: "comprimir-pdf-a-2mb", pt: "comprimir-pdf-para-2mb", en: "compress-pdf-to-2mb" },
    aliases: { es: ["comprimir-pdf-a-2-mb", "reducir-pdf-a-2mb"], pt: ["comprimir-pdf-para-2-mb", "reduzir-pdf-para-2mb"], en: ["compress-pdf-to-2-mb"] },
  },
  {
    id: "pdf-1mb",
    tool: "pdf-compress",
    preset: { size: megabytes(1) },
    slug: { es: "comprimir-pdf-a-1mb", pt: "comprimir-pdf-para-1mb", en: "compress-pdf-to-1mb" },
    aliases: { es: ["comprimir-pdf-a-1-mb", "reducir-pdf-a-1mb"], pt: ["comprimir-pdf-para-1-mb", "reduzir-pdf-para-1mb"], en: ["compress-pdf-to-1-mb"] },
  },
  {
    id: "pdf-500kb",
    tool: "pdf-compress",
    preset: { size: kilobytes(500) },
    slug: { es: "comprimir-pdf-a-500kb", pt: "comprimir-pdf-para-500kb", en: "compress-pdf-to-500kb" },
    aliases: { es: ["comprimir-pdf-a-500-kb"], pt: ["comprimir-pdf-para-500-kb"], en: ["compress-pdf-to-500-kb"] },
  },
  {
    id: "image-100kb",
    tool: "image-compress",
    preset: { size: kilobytes(100) },
    slug: { es: "comprimir-imagen-a-100kb", pt: "comprimir-imagem-para-100kb", en: "compress-image-to-100kb" },
    aliases: { es: ["comprimir-foto-a-100kb", "reducir-imagen-a-100kb"], pt: ["comprimir-foto-para-100kb"], en: ["compress-photo-to-100kb", "compress-jpg-to-100kb"] },
  },
  {
    id: "image-50kb",
    tool: "image-compress",
    preset: { size: kilobytes(50) },
    slug: { es: "comprimir-imagen-a-50kb", pt: "comprimir-imagem-para-50kb", en: "compress-image-to-50kb" },
    aliases: { es: ["comprimir-foto-a-50kb", "reducir-imagen-a-50kb"], pt: ["comprimir-foto-para-50kb"], en: ["compress-photo-to-50kb", "compress-jpg-to-50kb"] },
  },
  {
    id: "webp-jpg",
    tool: "image-convert",
    preset: { format: "jpeg" },
    slug: { es: "webp-a-jpg", pt: "webp-para-jpg", en: "webp-to-jpg" },
    aliases: { es: ["convertir-webp-a-jpg", "webp-a-jpeg"], pt: ["converter-webp-para-jpg", "webp-para-jpeg"], en: ["convert-webp-to-jpg", "webp-to-jpeg"] },
  },
  {
    id: "png-jpg",
    tool: "image-convert",
    preset: { format: "jpeg" },
    slug: { es: "png-a-jpg", pt: "png-para-jpg", en: "png-to-jpg" },
    aliases: { es: ["convertir-png-a-jpg", "png-a-jpeg"], pt: ["converter-png-para-jpg", "png-para-jpeg"], en: ["convert-png-to-jpg", "png-to-jpeg"] },
  },
  {
    id: "jpg-png",
    tool: "image-convert",
    preset: { format: "png" },
    slug: { es: "jpg-a-png", pt: "jpg-para-png", en: "jpg-to-png" },
    aliases: { es: ["convertir-jpg-a-png", "jpeg-a-png"], pt: ["converter-jpg-para-png", "jpeg-para-png"], en: ["convert-jpg-to-png", "jpeg-to-png"] },
  },
  {
    id: "pdf-png",
    tool: "pdf-to-images",
    preset: { format: "png" },
    slug: { es: "pdf-a-png", pt: "pdf-para-png", en: "pdf-to-png" },
    aliases: { es: ["convertir-pdf-a-png"], pt: ["converter-pdf-para-png"], en: ["convert-pdf-to-png"] },
  },
  {
    id: "pdf-pages",
    tool: "pdf-split",
    preset: { mode: "ranges" },
    slug: { es: "extraer-paginas-pdf", pt: "extrair-paginas-pdf", en: "extract-pdf-pages" },
    aliases: { es: ["extraer-paginas-de-un-pdf", "sacar-paginas-de-un-pdf"], pt: ["extrair-paginas-de-pdf"], en: ["extract-pages-from-pdf"] },
  },
];

export function findLanding(lang: Lang, slug: string | undefined) {
  return landings.find((landing) => landing.slug[lang] === slug);
}

export function landingHref(landing: Landing, lang: Lang) {
  return toolPath(lang, landing.slug[lang]);
}

export function landingAlternates(landing: Landing): Localized<string> {
  return byLang((lang) => landingHref(landing, lang));
}
