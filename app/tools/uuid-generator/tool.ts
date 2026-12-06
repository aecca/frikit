import { Hash } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "uuid-generator",
  category: "dev",
  icon: Hash,
  slug: { es: "generador-de-uuid", pt: "gerador-de-uuid", en: "uuid-generator" },
} satisfies ToolInfo;
