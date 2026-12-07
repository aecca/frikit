import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "math-grapher",
  category: "calculators",
  icon: "chart-line",
  layout: "workspace",
  slug: {
    es: "calculadora-cientifica-grafica",
    pt: "calculadora-cientifica-grafica",
    en: "scientific-graphing-calculator",
  },
} satisfies ToolInfo;
