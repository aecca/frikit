import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "vacation-calculator",
  category: "calculators",
  icon: "beach",
  slug: { es: "calcular-vacaciones", pt: "calcular-ferias-argentina-uruguai-mexico", en: "vacation-pay-calculator" },
  countries: ["AR", "MX", "UY"],
} satisfies ToolInfo;
