import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "aguinaldo-calculator",
  category: "calculators",
  icon: "gift-card",
  slug: { es: "calcular-aguinaldo", pt: "calcular-aguinaldo", en: "aguinaldo-calculator" },
  countries: ["AR", "MX", "UY"],
} satisfies ToolInfo;
