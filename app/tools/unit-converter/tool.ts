import { ArrowRightLeft } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "unit-converter",
  category: "calculators",
  icon: ArrowRightLeft,
  slug: { es: "conversor-de-unidades", pt: "conversor-de-unidades", en: "unit-converter" },
} satisfies ToolInfo;
