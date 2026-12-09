import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-transcribe",
  category: "media",
  icon: "subtitles",
  slug: { es: "transcribir-audio", pt: "transcrever-audio", en: "transcribe-audio" },
  layout: "workspace",
  input: ["audio", "video"],
  internet: "first-use",
} satisfies ToolInfo;
