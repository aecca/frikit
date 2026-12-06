import { Scaling } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-resize",
  category: "images",
  icon: Scaling,
  slug: { es: "redimensionar-imagen", pt: "redimensionar-imagem", en: "resize-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
