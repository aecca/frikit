import { MapPinOff } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-metadata",
  category: "images",
  icon: MapPinOff,
  slug: { es: "quitar-metadatos-foto", pt: "remover-metadados-foto", en: "remove-photo-metadata" },
  name: { es: "Quitar datos de fotos", pt: "Remover dados de fotos", en: "Remove photo data" },
  description: {
    es: "Mira si tu foto guarda dónde y cuándo la tomaste, y bórralo sin perder calidad.",
    pt: "Veja se sua foto guarda onde e quando foi tirada e apague sem perder qualidade.",
    en: "See if your photo saves where and when you took it, and erase it losslessly.",
  },
  keywords: {
    es: ["quitar metadatos", "borrar exif", "quitar ubicación de una foto", "eliminar gps", "eliminar metadatos de imagen"],
    pt: ["remover metadados", "apagar exif", "remover localização da foto", "remover gps da foto", "apagar metadados de imagem"],
    en: ["remove metadata", "remove exif", "remove location from photo", "strip gps data", "exif remover"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
