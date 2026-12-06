import { Sheet } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "csv-json",
  category: "dev",
  icon: Sheet,
  slug: { es: "csv-a-json", pt: "csv-para-json", en: "csv-to-json" },
} satisfies ToolInfo;
