import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-trim",
  category: "media",
  icon: "waveform",
  slug: { es: "cortar-audio", pt: "cortar-audio", en: "trim-audio" },
  layout: "workspace",
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
