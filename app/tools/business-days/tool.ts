import { CalendarDays } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "business-days",
  category: "calculators",
  icon: CalendarDays,
  slug: { es: "calcular-dias-habiles", pt: "calcular-dias-uteis", en: "business-days-calculator" },
} satisfies ToolInfo;
