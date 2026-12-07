import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cpf",
  category: "documents",
  icon: "user-check",
  slug: { es: "validar-cpf", pt: "validar-cpf", en: "brazil-cpf-validator" },
  countries: ["BR"],
} satisfies ToolInfo;
