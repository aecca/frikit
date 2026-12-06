import { BadgePercent } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "margin-calculator",
  category: "calculators",
  icon: BadgePercent,
  layout: "workspace",
  slug: {
    es: "margen-y-punto-equilibrio",
    pt: "margem-e-ponto-equilibrio",
    en: "margin-breakeven-calculator",
  },
};
