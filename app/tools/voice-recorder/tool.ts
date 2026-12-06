import { Mic } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "voice-recorder",
  category: "media",
  icon: Mic,
  slug: { es: "grabadora-de-voz", pt: "gravador-de-voz", en: "voice-recorder" },
  name: { es: "Grabadora de voz", pt: "Gravador de voz", en: "Voice recorder" },
  description: {
    es: "Graba tu voz con el micrófono y guárdala en MP3 o M4A.",
    pt: "Grave sua voz com o microfone e salve em MP3 ou M4A.",
    en: "Record your voice with the microphone and save it as MP3 or M4A.",
  },
  keywords: {
    es: ["grabar audio", "grabar voz", "grabar nota de voz", "grabadora de audio", "grabar mp3"],
    pt: ["gravar áudio", "gravar voz", "gravar nota de voz", "gravador de áudio", "gravar mp3"],
    en: ["audio recorder", "record audio", "record voice", "microphone recorder", "record mp3"],
  },
  output: "audio",
} satisfies ToolInfo;
