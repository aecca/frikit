import { FileMusic } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-convert",
  category: "media",
  icon: FileMusic,
  slug: { es: "convertir-audio", pt: "converter-audio", en: "audio-converter" },
  name: { es: "Convertir audio", pt: "Converter áudio", en: "Audio converter" },
  description: {
    es: "Pasa audios de WhatsApp, M4A, WAV u OGG a MP3 y otros formatos.",
    pt: "Converta áudios do WhatsApp, M4A, WAV ou OGG em MP3 e outros formatos.",
    en: "Turn WhatsApp voice notes, M4A, WAV or OGG files into MP3 and more.",
  },
  keywords: {
    es: ["audio de whatsapp a mp3", "opus a mp3", "m4a a mp3", "wav a mp3", "ogg a mp3", "nota de voz a mp3"],
    pt: ["áudio do whatsapp para mp3", "opus para mp3", "m4a para mp3", "wav para mp3", "ogg para mp3"],
    en: ["whatsapp audio to mp3", "opus to mp3", "m4a to mp3", "wav to mp3", "ogg to mp3"],
  },
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
