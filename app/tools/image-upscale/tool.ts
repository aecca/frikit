import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-upscale",
  category: "images",
  icon: "arrows-out",
  slug: { es: "ampliar-imagen", pt: "ampliar-imagem", en: "upscale-image" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
} satisfies ToolInfo;
