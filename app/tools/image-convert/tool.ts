import { RefreshCw } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-convert",
  category: "images",
  icon: RefreshCw,
  slug: { es: "convertir-imagen", pt: "converter-imagem", en: "convert-image" },
  name: { es: "Convertir imágenes", pt: "Converter imagens", en: "Convert images" },
  description: {
    es: "Pasa tus imágenes a JPG, PNG, WebP o AVIF, una o muchas a la vez.",
    pt: "Converta imagens para JPG, PNG, WebP ou AVIF, várias de uma vez.",
    en: "Convert images to JPG, PNG, WebP or AVIF, one or many at once.",
  },
  keywords: {
    es: [
      "webp a jpg",
      "png a jpg",
      "jpg a png",
      "convertir imagen",
      "cambiar formato de imagen",
      "convertir a webp",
      "convertir a avif",
    ],
    pt: [
      "webp para jpg",
      "png para jpg",
      "jpg para png",
      "converter imagem",
      "mudar formato da imagem",
      "converter para webp",
      "converter para avif",
    ],
    en: [
      "webp to jpg",
      "png to jpg",
      "jpg to png",
      "image converter",
      "change image format",
      "convert to webp",
      "convert to avif",
    ],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
