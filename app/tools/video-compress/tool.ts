import { Shrink } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-compress",
  category: "media",
  icon: Shrink,
  slug: { es: "comprimir-video", pt: "comprimir-video", en: "compress-video" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
