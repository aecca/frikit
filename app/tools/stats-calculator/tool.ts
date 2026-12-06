import { BarChart3 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "stats-calculator",
  category: "calculators",
  icon: BarChart3,
  layout: "workspace",
  slug: {
    es: "estadistica-y-regresion",
    pt: "estatistica-e-regressao",
    en: "statistics-regression-calculator",
  },
};
