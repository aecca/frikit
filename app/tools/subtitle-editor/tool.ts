import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "subtitle-editor",
  category: "media",
  icon: "closed-captioning",
  layout: "workspace",
  slug: {
    es: "editor-subtitulos-srt",
    pt: "editor-legendas-srt",
    en: "srt-vtt-subtitle-editor",
  },
} satisfies ToolInfo;
