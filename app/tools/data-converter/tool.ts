import { Braces } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "data-converter",
  category: "data",
  icon: Braces,
  slug: { es: "json-yaml-toml", pt: "json-yaml-toml", en: "json-yaml-toml" },
  layout: "workspace",
} satisfies ToolInfo;
