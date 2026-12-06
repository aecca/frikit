import { HandCoins } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "loan-calculator",
  category: "calculators",
  icon: HandCoins,
  slug: { es: "simulador-de-prestamos", pt: "simulador-de-emprestimo", en: "loan-calculator" },
  name: { es: "Simulador de préstamos", pt: "Simulador de empréstimo", en: "Loan calculator" },
  description: {
    es: "Calcula la cuota mensual de un préstamo y su tabla de pagos.",
    pt: "Calcule a parcela de um empréstimo e a tabela mês a mês.",
    en: "Work out a loan's monthly payment and its payment schedule.",
  },
  keywords: {
    es: [
      "calcular cuota de préstamo",
      "tabla de amortización",
      "cuota fija",
      "sistema francés",
      "tea",
      "tna",
      "crédito personal",
      "crédito hipotecario",
    ],
    pt: ["calcular parcela", "tabela price", "simulador de financiamento", "juros ao mês", "amortização"],
    en: ["loan payment calculator", "amortization schedule", "mortgage calculator", "monthly payment", "apr"],
  },
} satisfies ToolInfo;
