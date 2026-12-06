import { VolumeX } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-mute",
  category: "media",
  icon: VolumeX,
  slug: { es: "quitar-audio-de-video", pt: "remover-audio-de-video", en: "remove-audio-from-video" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
