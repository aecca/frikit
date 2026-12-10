import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "dismissal-calculator",
  category: "calculators",
  icon: "user-remove",
  slug: { es: "calcular-despido", pt: "calcular-demissao-argentina-uruguai", en: "argentina-uruguay-severance-calculator" },
  countries: ["AR", "UY"],
} satisfies ToolInfo;
