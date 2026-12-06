import { VolumeX } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-mute",
  category: "media",
  icon: VolumeX,
  slug: { es: "quitar-audio-de-video", pt: "remover-audio-de-video", en: "remove-audio-from-video" },
  name: { es: "Quitar audio de video", pt: "Remover áudio de vídeo", en: "Remove audio from video" },
  description: {
    es: "Deja tu video sin sonido al instante y sin perder calidad.",
    pt: "Deixe seu vídeo sem som na hora e sem perder qualidade.",
    en: "Make your video silent in an instant, without losing quality.",
  },
  keywords: {
    es: ["silenciar video", "quitar el sonido a un video", "video sin sonido", "eliminar audio de video"],
    pt: ["silenciar vídeo", "tirar o som do vídeo", "vídeo sem som", "apagar áudio do vídeo"],
    en: ["mute video", "remove sound from video", "silent video", "strip audio from video"],
  },
  input: "video",
  output: "video",
} satisfies ToolInfo;
