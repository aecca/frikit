import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "compound-interest",
  category: "calculators",
  icon: "trend-up",
  slug: {
    es: "interes-compuesto-tir",
    pt: "juros-compostos-tir",
    en: "compound-interest-irr",
  },
} satisfies ToolInfo;
