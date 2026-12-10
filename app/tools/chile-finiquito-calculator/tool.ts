import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "chile-finiquito-calculator",
  category: "calculators",
  icon: "agreement",
  slug: { es: "calcular-finiquito-chile", pt: "calcular-rescisao-chile", en: "chile-severance-calculator" },
  countries: ["CL"],
} satisfies ToolInfo;
