import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-compress",
  category: "media",
  icon: "arrows-in-line-horizontal",
  slug: { es: "comprimir-video", pt: "comprimir-video", en: "compress-video" },
  layout: "workspace",
  input: "video",
  output: "video",
  internet: "first-use",
  sample: ["atardecer.mp4"],
} satisfies ToolInfo;
