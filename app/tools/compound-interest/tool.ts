import { TrendingUp } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "compound-interest",
  category: "calculators",
  icon: TrendingUp,
  layout: "workspace",
  slug: {
    es: "interes-compuesto-tir",
    pt: "juros-compostos-tir",
    en: "compound-interest-irr",
  },
};
