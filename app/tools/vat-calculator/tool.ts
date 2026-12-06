import { Receipt } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "vat-calculator",
  category: "calculators",
  icon: Receipt,
  slug: { es: "calcular-iva", pt: "calcular-iva", en: "vat-calculator" },
} satisfies ToolInfo;
