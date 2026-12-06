import { Banknote } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "clabe",
  category: "documents",
  icon: Banknote,
  slug: { es: "validar-clabe", pt: "validar-clabe-mexico", en: "mexico-clabe-validator" },
} satisfies ToolInfo;
