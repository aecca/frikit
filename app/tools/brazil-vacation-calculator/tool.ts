import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "brazil-vacation-calculator",
  category: "calculators",
  icon: "airplane",
  slug: { es: "calcular-vacaciones-brasil", pt: "calcular-ferias", en: "brazil-vacation-pay-calculator" },
  countries: ["BR"],
} satisfies ToolInfo;
