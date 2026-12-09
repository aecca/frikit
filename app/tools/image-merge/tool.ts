import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-merge",
  category: "images",
  icon: "columns",
  slug: { es: "unir-imagenes", pt: "juntar-imagens", en: "merge-images" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg", "ciudad.jpg"],
} satisfies ToolInfo;
