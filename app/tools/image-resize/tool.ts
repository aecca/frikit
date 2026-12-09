import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-resize",
  category: "images",
  icon: "resize",
  slug: { es: "redimensionar-imagen", pt: "redimensionar-imagem", en: "resize-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg", "ciudad.jpg"],
} satisfies ToolInfo;
