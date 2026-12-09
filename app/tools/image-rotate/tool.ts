import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-rotate",
  category: "images",
  icon: "arrow-clockwise",
  slug: { es: "rotar-imagen", pt: "girar-imagem", en: "rotate-image" },
  layout: "workspace",
  input: "image",
  output: "image",
  internet: "first-use",
  sample: ["paisaje.jpg"],
} satisfies ToolInfo;
