import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-compress",
  category: "images",
  icon: "arrows-in",
  slug: { es: "comprimir-imagen", pt: "comprimir-imagem", en: "compress-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg", "ciudad.jpg"],
} satisfies ToolInfo;
