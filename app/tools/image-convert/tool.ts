import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-convert",
  category: "images",
  icon: "swap",
  slug: { es: "convertir-imagen", pt: "converter-imagem", en: "convert-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg", "ciudad.jpg"],
} satisfies ToolInfo;
