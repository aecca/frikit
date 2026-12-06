import { Barcode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "barcode-generator",
  category: "generators",
  icon: Barcode,
  slug: { es: "generador-codigo-de-barras", pt: "gerador-codigo-de-barras", en: "barcode-generator" },
  output: "image",
} satisfies ToolInfo;
