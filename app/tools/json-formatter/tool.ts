import { Braces } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "json-formatter",
  category: "dev",
  icon: Braces,
  slug: { es: "formatear-json", pt: "formatar-json", en: "json-formatter" },
} satisfies ToolInfo;
