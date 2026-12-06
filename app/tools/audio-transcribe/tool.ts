import { Captions } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-transcribe",
  category: "media",
  icon: Captions,
  slug: { es: "transcribir-audio", pt: "transcrever-audio", en: "transcribe-audio" },
  layout: "workspace",
  input: ["audio", "video"],
} satisfies ToolInfo;
