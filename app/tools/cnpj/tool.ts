import { Building } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cnpj",
  category: "documents",
  icon: Building,
  slug: { es: "validar-cnpj", pt: "validar-cnpj", en: "brazil-cnpj-validator" },
} satisfies ToolInfo;
