import { Film } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "video-trim",
  category: "media",
  icon: Film,
  slug: { es: "cortar-video", pt: "cortar-video", en: "trim-video" },
  name: { es: "Cortar video", pt: "Cortar vídeo", en: "Trim video" },
  description: {
    es: "Elige dónde empieza y dónde termina tu video, y descarga solo esa parte.",
    pt: "Escolha onde o seu vídeo começa e termina e baixe só esse trecho.",
    en: "Pick where your video starts and ends, and download just that part.",
  },
  keywords: {
    es: ["recortar video", "cortar mp4", "acortar video", "partir video"],
    pt: ["recortar vídeo", "cortar mp4", "encurtar vídeo", "dividir vídeo"],
    en: ["cut video", "video cutter", "trim mp4", "shorten video"],
  },
  input: "video",
  output: "video",
} satisfies ToolInfo;
