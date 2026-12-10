import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "business-days",
  category: "calculators",
  icon: "calendar-check",
  slug: { es: "calcular-dias-habiles", pt: "calcular-dias-uteis", en: "business-days-calculator" },
  countries: ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"],
} satisfies ToolInfo;
