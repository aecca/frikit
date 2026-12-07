import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cuit",
  category: "documents",
  icon: "identification-badge",
  slug: { es: "validar-cuit", pt: "validar-cuit-argentina", en: "argentina-cuit-validator" },
  countries: ["AR"],
} satisfies ToolInfo;
