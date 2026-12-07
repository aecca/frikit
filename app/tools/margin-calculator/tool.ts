import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "margin-calculator",
  category: "calculators",
  icon: "seal-percent",
  slug: {
    es: "margen-y-punto-equilibrio",
    pt: "margem-e-ponto-equilibrio",
    en: "margin-breakeven-calculator",
  },
} satisfies ToolInfo;
