import { FileCode2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "schema-robots",
  category: "dev",
  icon: FileCode2,
  slug: { es: "generador-schema-robots", pt: "gerador-schema-robots", en: "schema-robots-generator" },
  layout: "workspace",
} satisfies ToolInfo;
