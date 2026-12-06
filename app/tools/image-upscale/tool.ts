import { ImageUpscale } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-upscale",
  category: "images",
  icon: ImageUpscale,
  slug: { es: "ampliar-imagen", pt: "ampliar-imagem", en: "upscale-image" },
  name: { es: "Ampliar imagen", pt: "Ampliar imagem", en: "Upscale image" },
  description: {
    es: "Agranda fotos al doble o al cuádruple con más nitidez.",
    pt: "Aumente fotos para o dobro ou o quádruplo com mais nitidez.",
    en: "Enlarge photos two or four times with sharper detail.",
  },
  keywords: {
    es: ["mejorar calidad de imagen", "aumentar resolución", "agrandar foto", "foto pixelada", "upscale"],
    pt: ["melhorar qualidade da imagem", "aumentar resolução", "aumentar foto", "foto pixelada", "upscale"],
    en: ["image upscaler", "increase resolution", "enlarge photo", "enhance image", "super resolution"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
