import { Percent } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "percentage",
  category: "calculators",
  icon: Percent,
  slug: { es: "calcular-porcentaje", pt: "calcular-porcentagem", en: "percentage-calculator" },
} satisfies ToolInfo;
