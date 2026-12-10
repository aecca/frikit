import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "public-holidays",
  category: "calculators",
  icon: "calendar-star",
  slug: { es: "feriados", pt: "feriados-nacionais", en: "public-holidays" },
  countries: ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"],
} satisfies ToolInfo;
