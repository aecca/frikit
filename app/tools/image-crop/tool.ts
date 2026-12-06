import { Crop } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-crop",
  category: "images",
  icon: Crop,
  slug: { es: "recortar-imagen", pt: "recortar-imagem", en: "crop-image" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
