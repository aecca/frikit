import { Crop } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-crop",
  category: "images",
  icon: Crop,
  slug: { es: "recortar-imagen", pt: "recortar-imagem", en: "crop-image" },
  name: { es: "Recortar imagen", pt: "Recortar imagem", en: "Crop image" },
  description: {
    es: "Recorta tu foto libremente o en cuadrado, 4:5, 16:9 y otras medidas.",
    pt: "Recorte sua foto livremente ou em quadrado, 4:5, 16:9 e outras medidas.",
    en: "Crop your photo freely or to a square, 4:5, 16:9 and other sizes.",
  },
  keywords: {
    es: ["recortar foto", "cortar imagen", "recortar en cuadrado", "recortar foto para instagram", "cortar foto online"],
    pt: ["recortar foto", "cortar imagem", "recortar em quadrado", "recortar foto para instagram", "cortar foto online"],
    en: ["crop photo", "cut image", "crop to square", "crop photo for instagram", "crop image online"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
