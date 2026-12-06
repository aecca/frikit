import { AudioLines } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "audio-denoise",
  category: "media",
  icon: AudioLines,
  slug: { es: "quitar-ruido-audio", pt: "remover-ruido-audio", en: "remove-audio-noise" },
  name: { es: "Quitar ruido de audio", pt: "Remover ruído de áudio", en: "Remove noise from audio" },
  description: {
    es: "Limpia el ruido de fondo de notas de voz, llamadas y clases.",
    pt: "Limpe o ruído de fundo de áudios, chamadas e aulas gravadas.",
    en: "Clean background noise from voice notes, calls and lectures.",
  },
  keywords: {
    es: ["eliminar ruido de fondo", "limpiar audio", "reducir ruido", "mejorar nota de voz", "audio con ruido"],
    pt: ["remover ruído de fundo", "limpar áudio", "reduzir ruído", "melhorar áudio do whatsapp", "áudio com ruído"],
    en: ["remove background noise", "clean up audio", "noise reduction", "improve voice recording", "denoise audio"],
  },
  input: "audio",
  output: "audio",
} satisfies ToolInfo;
