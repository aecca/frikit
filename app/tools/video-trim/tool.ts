import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-trim",
  category: "media",
  icon: "film-slate",
  slug: { es: "cortar-video", pt: "cortar-video", en: "trim-video" },
  layout: "workspace",
  input: "video",
  output: "video",
  internet: "first-use",
  sample: ["atardecer.mp4"],
} satisfies ToolInfo;
