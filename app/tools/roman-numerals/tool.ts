import { Landmark } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "roman-numerals",
  category: "calculators",
  icon: Landmark,
  slug: { es: "numeros-romanos", pt: "numeros-romanos", en: "roman-numerals" },
} satisfies ToolInfo;
