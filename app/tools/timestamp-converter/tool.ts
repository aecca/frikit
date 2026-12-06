import { CalendarClock } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "timestamp-converter",
  category: "dev",
  icon: CalendarClock,
  slug: { es: "convertir-timestamp", pt: "converter-timestamp", en: "timestamp-converter" },
} satisfies ToolInfo;
