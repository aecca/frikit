import { ImageDown } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-compress",
  category: "images",
  icon: ImageDown,
  slug: { es: "comprimir-imagen", pt: "comprimir-imagem", en: "compress-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
