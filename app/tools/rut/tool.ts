import { Contact } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rut",
  category: "documents",
  icon: Contact,
  slug: { es: "validar-rut", pt: "validar-rut-chile", en: "chile-rut-validator" },
} satisfies ToolInfo;
