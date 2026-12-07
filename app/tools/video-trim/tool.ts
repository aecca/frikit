import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-trim",
  category: "media",
  icon: "film-slate",
  slug: { es: "cortar-video", pt: "cortar-video", en: "trim-video" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
