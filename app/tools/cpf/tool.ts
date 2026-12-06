import { UserRoundCheck } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cpf",
  category: "documents",
  icon: UserRoundCheck,
  slug: { es: "validar-cpf", pt: "validar-cpf", en: "brazil-cpf-validator" },
} satisfies ToolInfo;
