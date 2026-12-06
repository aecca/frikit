import { ListVideo } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-merge",
  category: "media",
  icon: ListVideo,
  slug: { es: "unir-videos", pt: "juntar-videos", en: "merge-videos" },
  layout: "workspace",
  input: "video",
  output: "video",
} satisfies ToolInfo;
