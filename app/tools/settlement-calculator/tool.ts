import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "settlement-calculator",
  category: "calculators",
  icon: "door-open",
  slug: { es: "calcular-liquidacion", pt: "calcular-liquidacao-peru", en: "peru-final-settlement-calculator" },
  countries: ["PE"],
} satisfies ToolInfo;
