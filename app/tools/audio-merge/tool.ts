import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-merge",
  category: "media",
  icon: "playlist",
  slug: { es: "unir-audios", pt: "juntar-audios", en: "merge-audio" },
  layout: "workspace",
  input: "audio",
  output: "audio",
  internet: "first-use",
  sample: ["melodia.m4a", "acordes.m4a"],
} satisfies ToolInfo;
