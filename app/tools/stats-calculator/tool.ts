import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "stats-calculator",
  category: "calculators",
  icon: "chart-bar",
  slug: {
    es: "estadistica-y-regresion",
    pt: "estatistica-e-regressao",
    en: "statistics-regression-calculator",
  },
} satisfies ToolInfo;
