import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "voice-recorder",
  category: "media",
  icon: "microphone",
  slug: { es: "grabadora-de-voz", pt: "gravador-de-voz", en: "voice-recorder" },
  output: "audio",
} satisfies ToolInfo;
