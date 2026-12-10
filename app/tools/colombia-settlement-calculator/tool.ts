import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "colombia-settlement-calculator",
  category: "calculators",
  icon: "work-history",
  slug: { es: "calcular-liquidacion-colombia", pt: "calcular-liquidacao-colombia", en: "colombia-final-settlement-calculator" },
  countries: ["CO"],
} satisfies ToolInfo;
