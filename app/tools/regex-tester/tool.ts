import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "regex-tester",
  category: "dev",
  icon: "asterisk",
  slug: { es: "probar-regex", pt: "testar-regex", en: "regex-tester" },
  internet: "first-use",
} satisfies ToolInfo;
