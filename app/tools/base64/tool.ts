import { Binary } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "base64",
  category: "dev",
  icon: Binary,
  slug: { es: "codificar-base64", pt: "codificar-base64", en: "base64-encode-decode" },
  name: { es: "Codificar y decodificar Base64", pt: "Codificar e decodificar Base64", en: "Base64 encoder and decoder" },
  description: {
    es: "Pasa texto o archivos a Base64, y Base64 a texto o archivo.",
    pt: "Converta texto ou arquivos em Base64, e Base64 em texto ou arquivo.",
    en: "Turn text or files into Base64, and Base64 back into text or files.",
  },
  keywords: {
    es: ["decodificar base64", "base64 a imagen", "imagen a base64", "base64 a pdf", "base64 a texto", "data url"],
    pt: ["decodificar base64", "base64 para imagem", "imagem para base64", "base64 para pdf", "base64 para texto", "data url"],
    en: ["base64 decode", "base64 to image", "image to base64", "base64 to pdf", "base64 to text", "data url"],
  },
  output: "image",
} satisfies ToolInfo;
