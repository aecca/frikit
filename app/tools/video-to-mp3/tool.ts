import { Music } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-to-mp3",
  category: "media",
  icon: Music,
  slug: { es: "video-a-mp3", pt: "video-para-mp3", en: "video-to-mp3" },
  name: { es: "Video a MP3", pt: "Vídeo para MP3", en: "Video to MP3" },
  description: {
    es: "Saca el audio de tus videos y guárdalo en MP3, M4A o WAV.",
    pt: "Extraia o áudio dos seus vídeos e salve em MP3, M4A ou WAV.",
    en: "Pull the audio out of your videos and save it as MP3, M4A or WAV.",
  },
  keywords: {
    es: ["extraer audio de un video", "convertir video a mp3", "mp4 a mp3", "sacar el audio de un video"],
    pt: ["extrair áudio de vídeo", "converter vídeo em mp3", "mp4 para mp3", "tirar o áudio de um vídeo"],
    en: ["extract audio from video", "mp4 to mp3", "video to audio", "convert video to mp3"],
  },
  input: "video",
  output: "audio",
} satisfies ToolInfo;
