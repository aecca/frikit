import { Clapperboard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-to-gif",
  category: "media",
  icon: Clapperboard,
  slug: { es: "video-a-gif", pt: "video-para-gif", en: "video-to-gif" },
  layout: "workspace",
  input: "video",
  output: "image",
} satisfies ToolInfo;
