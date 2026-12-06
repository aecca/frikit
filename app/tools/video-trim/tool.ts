import { Film } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-trim",
  category: "media",
  icon: Film,
  slug: { es: "cortar-video", pt: "cortar-video", en: "trim-video" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
