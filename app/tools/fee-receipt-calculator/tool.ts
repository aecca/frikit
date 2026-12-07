import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "fee-receipt-calculator",
  category: "calculators",
  icon: "money-wavy",
  slug: { es: "calcular-recibo-por-honorarios", pt: "recibo-por-honorarios-peru", en: "peru-fee-receipt-calculator" },
  countries: ["PE"],
} satisfies ToolInfo;
