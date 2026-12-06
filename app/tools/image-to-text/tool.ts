import { ScanText } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-to-text",
  category: "text",
  icon: ScanText,
  slug: { es: "imagen-a-texto", pt: "imagem-para-texto", en: "image-to-text" },
  name: { es: "Imagen a texto (OCR)", pt: "Imagem para texto (OCR)", en: "Image to text (OCR)" },
  description: {
    es: "Saca el texto de fotos, capturas y documentos escaneados para copiarlo.",
    pt: "Extraia o texto de fotos, capturas de tela e documentos digitalizados.",
    en: "Get the text out of photos, screenshots and scanned documents.",
  },
  keywords: {
    es: ["ocr", "extraer texto de una imagen", "copiar texto de una foto", "foto a texto", "escanear texto"],
    pt: ["ocr", "extrair texto de imagem", "copiar texto de foto", "foto para texto", "digitalizar texto"],
    en: ["ocr", "extract text from image", "photo to text", "picture to text", "copy text from image"],
  },
  input: "image",
} satisfies ToolInfo;
