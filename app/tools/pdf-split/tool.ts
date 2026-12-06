import { Scissors } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-split",
  category: "pdf",
  icon: Scissors,
  slug: { es: "dividir-pdf", pt: "dividir-pdf", en: "split-pdf" },
  name: { es: "Dividir PDF", pt: "Dividir PDF", en: "Split PDF" },
  description: {
    es: "Separa un PDF en varios o saca solo las páginas que necesitas.",
    pt: "Separe um PDF em vários ou tire só as páginas de que você precisa.",
    en: "Split a PDF into several files or pull out just the pages you need.",
  },
  keywords: {
    es: ["separar pdf", "extraer páginas de pdf", "cortar pdf", "sacar páginas de un pdf", "separar hojas de pdf"],
    pt: ["separar pdf", "extrair páginas de pdf", "cortar pdf", "dividir pdf em páginas", "separar folhas de pdf"],
    en: ["separate pdf", "extract pdf pages", "cut pdf", "split pdf pages", "pdf splitter"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
