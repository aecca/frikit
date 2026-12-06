import { Palette } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-palette",
  category: "images",
  icon: Palette,
  slug: { es: "paleta-colores", pt: "paleta-cores", en: "image-palette" },
  layout: "workspace",
  input: "image",
} satisfies ToolInfo;
