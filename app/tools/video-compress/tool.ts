import { Shrink } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-compress",
  category: "media",
  icon: Shrink,
  slug: { es: "comprimir-video", pt: "comprimir-video", en: "compress-video" },
  name: { es: "Comprimir video", pt: "Comprimir vídeo", en: "Compress video" },
  description: {
    es: "Reduce el peso de tus videos para enviarlos por WhatsApp o por correo.",
    pt: "Reduza o tamanho dos seus vídeos para enviar pelo WhatsApp ou por e-mail.",
    en: "Make your videos smaller so you can send them by WhatsApp or email.",
  },
  keywords: {
    es: ["reducir tamaño de video", "comprimir video para whatsapp", "comprimir mp4", "bajar el peso de un video"],
    pt: ["reduzir tamanho de vídeo", "comprimir vídeo para whatsapp", "comprimir mp4", "diminuir vídeo"],
    en: ["reduce video size", "video compressor", "compress mp4", "shrink video"],
  },
  input: "video",
  output: "video",
} satisfies ToolInfo;
