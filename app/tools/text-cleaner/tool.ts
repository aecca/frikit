import { Eraser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "text-cleaner",
  category: "text",
  icon: Eraser,
  slug: { es: "limpiar-texto", pt: "limpar-texto", en: "text-cleaner" },
} satisfies ToolInfo;
