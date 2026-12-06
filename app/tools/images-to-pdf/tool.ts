import { FileImage } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "images-to-pdf",
  category: "pdf",
  icon: FileImage,
  slug: { es: "jpg-a-pdf", pt: "jpg-para-pdf", en: "jpg-to-pdf" },
  name: { es: "JPG a PDF", pt: "JPG para PDF", en: "JPG to PDF" },
  description: {
    es: "Convierte fotos en JPG, PNG o WebP en un PDF, una por página.",
    pt: "Converta fotos em JPG, PNG ou WebP em um PDF, uma por página.",
    en: "Turn JPG, PNG or WebP photos into one PDF, one photo per page.",
  },
  keywords: {
    es: ["imagen a pdf", "fotos a pdf", "png a pdf", "convertir foto en pdf", "pasar jpg a pdf"],
    pt: ["imagem para pdf", "fotos para pdf", "png para pdf", "converter foto em pdf", "transformar jpg em pdf"],
    en: ["image to pdf", "photos to pdf", "png to pdf", "convert photo to pdf", "picture to pdf"],
  },
  input: "image",
  output: "pdf",
} satisfies ToolInfo;
