import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-merge",
  category: "media",
  icon: "film-strip",
  slug: { es: "unir-videos", pt: "juntar-videos", en: "merge-videos" },
  layout: "workspace",
  input: "video",
  output: "video",
  internet: "first-use",
  sample: ["atardecer.mp4", "ciudad.mp4"],
} satisfies ToolInfo;
