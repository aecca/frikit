import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rut",
  category: "documents",
  icon: "user-square",
  slug: { es: "validar-rut", pt: "validar-rut-chile", en: "chile-rut-validator" },
  countries: ["CL"],
} satisfies ToolInfo;
