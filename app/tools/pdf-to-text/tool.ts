import { FileType } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-text",
  category: "pdf",
  icon: FileType,
  slug: { es: "pdf-a-texto", pt: "pdf-para-texto", en: "pdf-to-text" },
  name: { es: "PDF a texto", pt: "PDF para texto", en: "PDF to text" },
  description: {
    es: "Extrae el texto de un PDF para copiarlo o guardarlo como TXT.",
    pt: "Extraia o texto de um PDF para copiar ou salvar como TXT.",
    en: "Get the text out of a PDF to copy it or save it as a TXT file.",
  },
  keywords: {
    es: ["extraer texto de pdf", "copiar texto de pdf", "convertir pdf a txt", "sacar texto de pdf"],
    pt: ["extrair texto de pdf", "copiar texto de pdf", "converter pdf em txt"],
    en: ["extract text from pdf", "pdf to txt", "copy text from pdf"],
  },
  input: "pdf",
} satisfies ToolInfo;
