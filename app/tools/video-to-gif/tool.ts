import { Clapperboard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-to-gif",
  category: "media",
  icon: Clapperboard,
  slug: { es: "video-a-gif", pt: "video-para-gif", en: "video-to-gif" },
  name: { es: "Video a GIF", pt: "Vídeo para GIF", en: "Video to GIF" },
  description: {
    es: "Convierte un fragmento de tu video en un GIF animado.",
    pt: "Transforme um trecho do seu vídeo em um GIF animado.",
    en: "Turn a clip from your video into an animated GIF.",
  },
  keywords: {
    es: ["hacer un gif", "crear gif", "mp4 a gif", "convertir video en gif"],
    pt: ["fazer gif", "criar gif", "mp4 para gif", "converter vídeo em gif"],
    en: ["make a gif", "gif maker", "mp4 to gif", "convert video to gif"],
  },
  input: "video",
  output: "image",
} satisfies ToolInfo;
