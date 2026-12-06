import { AudioWaveform } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-trim",
  category: "media",
  icon: AudioWaveform,
  slug: { es: "cortar-audio", pt: "cortar-audio", en: "trim-audio" },
  name: { es: "Cortar audio", pt: "Cortar áudio", en: "Trim audio" },
  description: {
    es: "Recorta canciones y audios, o haz un tono de llamada con la parte que quieras.",
    pt: "Corte músicas e áudios ou crie um toque de celular com o trecho que quiser.",
    en: "Cut songs and recordings, or make a ringtone from the part you like.",
  },
  keywords: {
    es: ["cortar mp3", "recortar audio", "hacer un tono de llamada", "cortar una canción"],
    pt: ["cortar mp3", "recortar áudio", "fazer toque de celular", "cortar música"],
    en: ["cut mp3", "audio cutter", "ringtone maker", "trim mp3"],
  },
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
