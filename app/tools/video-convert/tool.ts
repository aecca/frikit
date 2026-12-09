import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-convert",
  category: "media",
  icon: "video",
  slug: { es: "convertir-video", pt: "converter-video", en: "video-converter" },
  layout: "workspace",
  input: "video",
  output: "video",
  internet: "first-use",
  sample: ["atardecer.mp4"],
} satisfies ToolInfo;
