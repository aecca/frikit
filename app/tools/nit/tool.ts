import { BadgeCheck } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "nit",
  category: "documents",
  icon: BadgeCheck,
  slug: { es: "validar-nit", pt: "validar-nit-colombia", en: "colombia-nit-validator" },
} satisfies ToolInfo;
