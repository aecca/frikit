import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "salary-calculator",
  category: "calculators",
  icon: "coins",
  slug: {
    es: "calculadora-sueldo-neto",
    pt: "calculadora-salario-liquido",
    en: "net-salary-calculator",
  },
  countries: ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"],
} satisfies ToolInfo;
