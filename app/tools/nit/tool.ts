import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "nit",
  category: "documents",
  icon: "seal-check",
  slug: { es: "validar-nit", pt: "validar-nit-colombia", en: "colombia-nit-validator" },
  countries: ["CO"],
} satisfies ToolInfo;
