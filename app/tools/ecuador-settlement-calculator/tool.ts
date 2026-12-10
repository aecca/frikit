import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ecuador-settlement-calculator",
  category: "calculators",
  icon: "briefcase-dollar",
  slug: { es: "calcular-liquidacion-ecuador", pt: "calcular-liquidacao-equador", en: "ecuador-final-settlement-calculator" },
  countries: ["EC"],
} satisfies ToolInfo;
