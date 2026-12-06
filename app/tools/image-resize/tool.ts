import { Scaling } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-resize",
  category: "images",
  icon: Scaling,
  slug: { es: "redimensionar-imagen", pt: "redimensionar-imagem", en: "resize-image" },
  name: { es: "Cambiar tamaño de imagen", pt: "Redimensionar imagem", en: "Resize image" },
  description: {
    es: "Cambia el tamaño de tus fotos por porcentaje o en píxeles exactos.",
    pt: "Mude o tamanho das suas fotos por porcentagem ou em pixels exatos.",
    en: "Make photos smaller or larger by percentage or to exact pixel dimensions.",
  },
  keywords: {
    es: [
      "redimensionar imagen",
      "reducir tamaño de foto",
      "cambiar píxeles",
      "achicar imagen",
      "agrandar imagen",
      "cambiar resolución de imagen",
    ],
    pt: [
      "redimensionar foto",
      "diminuir tamanho da imagem",
      "mudar pixels da imagem",
      "aumentar imagem",
      "alterar tamanho da imagem",
    ],
    en: ["resize photo", "change image size", "image resizer", "resize image in pixels", "make image smaller"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
