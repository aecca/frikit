import { Minimize2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-compress",
  category: "pdf",
  icon: Minimize2,
  slug: { es: "comprimir-pdf", pt: "comprimir-pdf", en: "compress-pdf" },
  name: { es: "Comprimir PDF", pt: "Comprimir PDF", en: "Compress PDF" },
  description: {
    es: "Reduce el tamaño de tus PDF sin que dejen de verse bien.",
    pt: "Diminua o tamanho dos seus PDFs mantendo uma boa qualidade.",
    en: "Make your PDFs smaller while keeping them looking good.",
  },
  keywords: {
    es: ["reducir tamaño de pdf", "bajar peso de pdf", "achicar pdf", "pdf más liviano", "optimizar pdf"],
    pt: ["reduzir tamanho de pdf", "diminuir pdf", "compactar pdf", "pdf mais leve", "otimizar pdf"],
    en: ["reduce pdf size", "shrink pdf", "make pdf smaller", "optimize pdf"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
