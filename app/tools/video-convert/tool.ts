import { SquarePlay } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-convert",
  category: "media",
  icon: SquarePlay,
  slug: { es: "convertir-video", pt: "converter-video", en: "video-converter" },
  name: { es: "Convertir video", pt: "Converter vídeo", en: "Video converter" },
  description: {
    es: "Pasa tus videos MOV, MKV o WebM a MP4 para verlos en cualquier equipo.",
    pt: "Converta vídeos MOV, MKV ou WebM em MP4 para ver em qualquer aparelho.",
    en: "Turn MOV, MKV or WebM videos into MP4 files that play on any device.",
  },
  keywords: {
    es: ["mov a mp4", "convertir a mp4", "webm a mp4", "mkv a mp4", "video de iphone a mp4"],
    pt: ["mov para mp4", "converter para mp4", "webm para mp4", "mkv para mp4", "vídeo do iphone para mp4"],
    en: ["mov to mp4", "convert to mp4", "webm to mp4", "mkv to mp4", "iphone video to mp4"],
  },
  input: "video",
  output: "video",
} satisfies ToolInfo;
