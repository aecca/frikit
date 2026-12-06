import { ImageUpscale } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-upscale",
  category: "images",
  icon: ImageUpscale,
  slug: { es: "ampliar-imagen", pt: "ampliar-imagem", en: "upscale-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
