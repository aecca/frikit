import { IdCardLanyard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cuit",
  category: "documents",
  icon: IdCardLanyard,
  slug: { es: "validar-cuit", pt: "validar-cuit-argentina", en: "argentina-cuit-validator" },
} satisfies ToolInfo;
