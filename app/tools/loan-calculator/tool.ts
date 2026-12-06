import { HandCoins } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "loan-calculator",
  category: "calculators",
  icon: HandCoins,
  slug: { es: "simulador-de-prestamos", pt: "simulador-de-emprestimo", en: "loan-calculator" },
} satisfies ToolInfo;
