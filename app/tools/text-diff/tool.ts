import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "text-diff",
  category: "text",
  icon: "plus-minus",
  slug: { es: "comparar-textos", pt: "comparar-textos", en: "compare-text" },
} satisfies ToolInfo;
