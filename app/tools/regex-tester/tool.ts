import { Regex } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "regex-tester",
  category: "dev",
  icon: Regex,
  slug: { es: "probar-regex", pt: "testar-regex", en: "regex-tester" },
} satisfies ToolInfo;
