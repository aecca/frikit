import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-denoise",
  category: "media",
  icon: "ear",
  slug: { es: "quitar-ruido-audio", pt: "remover-ruido-audio", en: "remove-audio-noise" },
  layout: "workspace",
  input: "audio",
  output: "audio",
  internet: "first-use",
} satisfies ToolInfo;
