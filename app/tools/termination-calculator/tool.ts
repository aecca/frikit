import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "termination-calculator",
  category: "calculators",
  icon: "scales",
  slug: { es: "calcular-rescision-brasil", pt: "calcular-rescisao", en: "brazil-termination-calculator" },
  countries: ["BR"],
} satisfies ToolInfo;
