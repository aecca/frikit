import { MonitorDot } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "screen-recorder",
  category: "media",
  icon: MonitorDot,
  slug: { es: "grabar-pantalla", pt: "gravar-tela", en: "screen-recorder" },
  output: "video",
} satisfies ToolInfo;
