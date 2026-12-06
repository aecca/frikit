import { ListVideo } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-merge",
  category: "media",
  icon: ListVideo,
  slug: { es: "unir-videos", pt: "juntar-videos", en: "merge-videos" },
  name: { es: "Unir videos", pt: "Juntar vídeos", en: "Merge videos" },
  description: {
    es: "Junta varios videos en uno solo, en el orden que quieras.",
    pt: "Junte vários vídeos em um só, na ordem que quiser.",
    en: "Join several videos into one, in the order you want.",
  },
  keywords: {
    es: ["juntar videos", "combinar videos", "pegar videos", "unir mp4"],
    pt: ["unir vídeos", "combinar vídeos", "mesclar vídeos", "juntar mp4"],
    en: ["join videos", "combine videos", "video joiner", "merge mp4"],
  },
  input: "video",
  output: "video",
} satisfies ToolInfo;
