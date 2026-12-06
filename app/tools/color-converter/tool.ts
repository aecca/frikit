import { Palette } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "color-converter",
  category: "dev",
  icon: Palette,
  slug: { es: "conversor-de-colores", pt: "conversor-de-cores", en: "color-converter" },
} satisfies ToolInfo;
