import { FileMusic } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-convert",
  category: "media",
  icon: FileMusic,
  slug: { es: "convertir-audio", pt: "converter-audio", en: "audio-converter" },
  layout: "workspace",
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
