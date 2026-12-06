import { ListMusic } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-merge",
  category: "media",
  icon: ListMusic,
  slug: { es: "unir-audios", pt: "juntar-audios", en: "merge-audio" },
  layout: "workspace",
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
