import { LineChart } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "math-grapher",
  category: "calculators",
  icon: LineChart,
  layout: "workspace",
  slug: {
    es: "calculadora-cientifica-grafica",
    pt: "calculadora-cientifica-grafica",
    en: "scientific-graphing-calculator",
  },
};
