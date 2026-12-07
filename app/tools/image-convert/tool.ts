import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-convert",
  category: "images",
  icon: "swap",
  slug: { es: "convertir-imagen", pt: "converter-imagem", en: "convert-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
