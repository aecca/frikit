import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cts-calculator",
  category: "calculators",
  icon: "piggy-bank",
  slug: { es: "calcular-cts", pt: "calcular-cts-peru", en: "peru-cts-calculator" },
  countries: ["PE"],
} satisfies ToolInfo;
