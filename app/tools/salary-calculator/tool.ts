import { Wallet } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "salary-calculator",
  category: "calculators",
  icon: Wallet,
  layout: "workspace",
  slug: {
    es: "calculadora-sueldo-neto",
    pt: "calculadora-salario-liquido",
    en: "net-salary-calculator",
  },
};
