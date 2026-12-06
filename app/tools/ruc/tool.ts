import { IdCard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ruc",
  category: "documents",
  icon: IdCard,
  slug: { es: "validar-ruc", pt: "validar-ruc-peru", en: "peru-ruc-validator" },
} satisfies ToolInfo;
