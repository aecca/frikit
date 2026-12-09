import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-to-gif",
  category: "media",
  icon: "gif",
  slug: { es: "video-a-gif", pt: "video-para-gif", en: "video-to-gif" },
  layout: "workspace",
  input: "video",
  output: "image",
  internet: "first-use",
  sample: ["atardecer.mp4"],
} satisfies ToolInfo;
