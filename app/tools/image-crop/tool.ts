import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-crop",
  category: "images",
  icon: "crop",
  slug: { es: "recortar-imagen", pt: "recortar-imagem", en: "crop-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg"],
} satisfies ToolInfo;
