import { SquarePlay } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-convert",
  category: "media",
  icon: SquarePlay,
  slug: { es: "convertir-video", pt: "converter-video", en: "video-converter" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
