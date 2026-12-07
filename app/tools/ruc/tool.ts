import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ruc",
  category: "documents",
  icon: "identification-card",
  slug: { es: "validar-ruc", pt: "validar-ruc-peru", en: "peru-ruc-validator" },
  countries: ["PE"],
} satisfies ToolInfo;
