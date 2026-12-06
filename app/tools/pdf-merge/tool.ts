import { Files } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-merge",
  category: "pdf",
  icon: Files,
  slug: { es: "unir-pdf", pt: "juntar-pdf", en: "merge-pdf" },
  name: { es: "Unir PDF", pt: "Juntar PDF", en: "Merge PDF" },
  description: {
    es: "Junta varios PDF en uno solo, en el orden que quieras.",
    pt: "Junte vários PDFs em um só, na ordem que quiser.",
    en: "Combine several PDFs into one, in the order you want.",
  },
  keywords: {
    es: ["juntar pdf", "combinar pdf", "unir archivos pdf", "pegar pdf"],
    pt: ["unir pdf", "combinar pdf", "mesclar pdf", "juntar arquivos pdf"],
    en: ["combine pdf", "join pdf", "merge pdf files", "put pdfs together"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
