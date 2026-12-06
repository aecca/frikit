import { AudioLines } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-denoise",
  category: "media",
  icon: AudioLines,
  slug: { es: "quitar-ruido-audio", pt: "remover-ruido-audio", en: "remove-audio-noise" },
  layout: "workspace",
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
