import { ImageDown } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-compress",
  category: "images",
  icon: ImageDown,
  slug: { es: "comprimir-imagen", pt: "comprimir-imagem", en: "compress-image" },
  name: { es: "Comprimir imágenes", pt: "Comprimir imagens", en: "Compress images" },
  description: {
    es: "Reduce el peso de tus fotos en JPG, PNG o WebP sin que se note la diferencia.",
    pt: "Reduza o peso das fotos em JPG, PNG ou WebP sem diferença visível.",
    en: "Make JPG, PNG or WebP photos lighter without a visible loss in quality.",
  },
  keywords: {
    es: ["reducir peso de imagen", "comprimir foto", "comprimir jpg", "comprimir png", "optimizar imágenes"],
    pt: ["reduzir tamanho de imagem", "comprimir foto", "comprimir jpg", "comprimir png", "otimizar imagens"],
    en: ["reduce image size", "compress photo", "compress jpg", "compress png", "optimize images"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
