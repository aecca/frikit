import { Smartphone } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "heic-to-jpg",
  category: "images",
  icon: Smartphone,
  slug: { es: "heic-a-jpg", pt: "heic-para-jpg", en: "heic-to-jpg" },
  name: { es: "HEIC a JPG", pt: "HEIC para JPG", en: "HEIC to JPG" },
  description: {
    es: "Pasa tus fotos HEIC del iPhone a JPG para abrirlas donde quieras.",
    pt: "Converta fotos HEIC do iPhone para JPG e abra em qualquer lugar.",
    en: "Turn iPhone HEIC photos into JPG files that open anywhere.",
  },
  keywords: {
    es: ["convertir heic a jpg", "fotos de iphone a jpg", "abrir archivo heic", "heif a jpg", "heic a jpeg"],
    pt: ["converter heic para jpg", "fotos do iphone para jpg", "abrir arquivo heic", "heif para jpg", "heic para jpeg"],
    en: ["convert heic to jpg", "iphone photos to jpg", "open heic file", "heif to jpg", "heic to jpeg"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
