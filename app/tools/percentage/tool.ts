import { Percent } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "percentage",
  category: "calculators",
  icon: Percent,
  slug: { es: "calcular-porcentaje", pt: "calcular-porcentagem", en: "percentage-calculator" },
  name: { es: "Calculadora de porcentajes", pt: "Calculadora de porcentagem", en: "Percentage calculator" },
  description: {
    es: "Calcula porcentajes, descuentos y cuánto subió o bajó un valor.",
    pt: "Calcule porcentagens, descontos e quanto um valor subiu ou caiu.",
    en: "Work out percentages, discounts and how much a value went up or down.",
  },
  keywords: {
    es: ["sacar porcentaje", "cuánto es el porcentaje", "aumento porcentual", "descuento", "regla del porcentaje"],
    pt: ["calcular porcentagem", "quanto é por cento", "aumento percentual", "desconto"],
    en: ["percent of a number", "percent change", "percentage increase", "discount calculator"],
  },
} satisfies ToolInfo;
