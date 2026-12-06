import { CircleUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cedula-ec",
  category: "documents",
  icon: CircleUser,
  slug: { es: "validar-cedula-ecuador", pt: "validar-cedula-equador", en: "ecuador-cedula-validator" },
} satisfies ToolInfo;
