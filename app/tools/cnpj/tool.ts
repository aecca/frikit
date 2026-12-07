import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cnpj",
  category: "documents",
  icon: "buildings",
  slug: { es: "validar-cnpj", pt: "validar-cnpj", en: "brazil-cnpj-validator" },
  countries: ["BR"],
} satisfies ToolInfo;
