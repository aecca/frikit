import { Barcode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "barcode-generator",
  category: "generators",
  icon: Barcode,
  slug: { es: "generador-codigo-de-barras", pt: "gerador-codigo-de-barras", en: "barcode-generator" },
  name: { es: "Generador de códigos de barras", pt: "Gerador de código de barras", en: "Barcode generator" },
  description: {
    es: "Crea códigos EAN-13, Code 128, UPC y más en PNG o SVG.",
    pt: "Crie códigos EAN-13, Code 128, UPC e outros em PNG ou SVG.",
    en: "Make EAN-13, Code 128, UPC and other barcodes as PNG or SVG.",
  },
  keywords: {
    es: ["código de barras", "ean 13", "code 128", "upc", "itf 14", "data matrix", "pdf417", "etiquetas de productos"],
    pt: ["código de barras", "ean 13", "code 128", "upc", "itf 14", "data matrix", "pdf417", "etiquetas de produtos"],
    en: ["barcode maker", "ean 13", "code 128", "upc", "itf 14", "data matrix", "pdf417", "product labels"],
  },
  output: "image",
} satisfies ToolInfo;
