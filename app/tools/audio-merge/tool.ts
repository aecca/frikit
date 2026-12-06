import { ListMusic } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-merge",
  category: "media",
  icon: ListMusic,
  slug: { es: "unir-audios", pt: "juntar-audios", en: "merge-audio" },
  name: { es: "Unir audios", pt: "Juntar áudios", en: "Merge audio" },
  description: {
    es: "Junta varios audios en uno solo, en MP3, M4A o WAV.",
    pt: "Junte vários áudios em um só, em MP3, M4A ou WAV.",
    en: "Join several audio files into one MP3, M4A or WAV.",
  },
  keywords: {
    es: ["juntar audios", "unir mp3", "combinar canciones", "unir notas de voz"],
    pt: ["unir áudios", "juntar mp3", "combinar músicas", "juntar notas de voz"],
    en: ["join audio", "combine mp3", "merge mp3", "audio joiner"],
  },
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
