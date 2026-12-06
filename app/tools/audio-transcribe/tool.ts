import { Captions } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-transcribe",
  category: "media",
  icon: Captions,
  slug: { es: "transcribir-audio", pt: "transcrever-audio", en: "transcribe-audio" },
  name: { es: "Transcribir audio a texto", pt: "Transcrever áudio em texto", en: "Transcribe audio to text" },
  description: {
    es: "Pasa audios y videos a texto, con subtítulos SRT y VTT.",
    pt: "Transforme áudios e vídeos em texto, com legendas SRT e VTT.",
    en: "Turn audio and video into text, with SRT and VTT subtitles.",
  },
  keywords: {
    es: ["audio a texto", "voz a texto", "transcribir nota de voz", "video a texto", "subtítulos srt", "whisper"],
    pt: ["áudio para texto", "voz para texto", "transcrever áudio do whatsapp", "vídeo para texto", "legendas srt", "whisper"],
    en: ["audio to text", "speech to text", "transcribe voice note", "video to text", "srt subtitles", "whisper"],
  },
  input: ["audio", "video"],
} satisfies ToolInfo;
