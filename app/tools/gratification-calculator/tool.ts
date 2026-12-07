import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "gratification-calculator",
  category: "calculators",
  icon: "gift",
  slug: { es: "calcular-gratificacion", pt: "calcular-gratificacao-peru", en: "peru-gratificacion-calculator" },
  countries: ["PE"],
} satisfies ToolInfo;
