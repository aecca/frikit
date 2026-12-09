import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-to-mp3",
  category: "media",
  icon: "music-notes",
  slug: { es: "video-a-mp3", pt: "video-para-mp3", en: "video-to-mp3" },
  layout: "workspace",
  input: "video",
  output: "audio",
  internet: "first-use",
  sample: ["atardecer.mp4"],
} satisfies ToolInfo;
