import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sunat-due-dates",
  category: "calculators",
  icon: "calendar-dots",
  slug: { es: "cronograma-sunat", pt: "cronograma-sunat-peru", en: "sunat-due-dates" },
  countries: ["PE"],
} satisfies ToolInfo;
