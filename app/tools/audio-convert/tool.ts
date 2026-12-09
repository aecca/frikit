import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-convert",
  category: "media",
  icon: "file-audio",
  slug: { es: "convertir-audio", pt: "converter-audio", en: "audio-converter" },
  layout: "workspace",
  input: "audio",
  output: "audio",
  internet: "first-use",
  sample: ["melodia.m4a"],
} satisfies ToolInfo;
