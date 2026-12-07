import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cedula-ec",
  category: "documents",
  icon: "user-circle",
  slug: { es: "validar-cedula-ecuador", pt: "validar-cedula-equador", en: "ecuador-cedula-validator" },
  countries: ["EC"],
} satisfies ToolInfo;
