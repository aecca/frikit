import { Captions } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "subtitle-editor",
  category: "media",
  icon: Captions,
  layout: "workspace",
  slug: {
    es: "editor-subtitulos-srt",
    pt: "editor-legendas-srt",
    en: "srt-vtt-subtitle-editor",
  },
};
