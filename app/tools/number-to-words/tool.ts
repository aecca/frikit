import { Letters } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "number-to-words",
  category: "documents",
  icon: Letters,
  slug: { es: "numeros-a-letras", pt: "numero-por-extenso", en: "number-to-words" },
} satisfies ToolInfo;
