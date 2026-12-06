import { Divide } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rule-of-three",
  category: "calculators",
  icon: Divide,
  slug: { es: "regla-de-tres", pt: "regra-de-tres", en: "rule-of-three" },
} satisfies ToolInfo;
