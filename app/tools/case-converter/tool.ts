import { CaseSensitive } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "case-converter",
  category: "text",
  icon: CaseSensitive,
  slug: { es: "convertir-mayusculas-minusculas", pt: "converter-maiusculas-minusculas", en: "case-converter" },
} satisfies ToolInfo;
