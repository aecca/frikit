import { ListOrdered } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-page-numbers",
  category: "pdf",
  icon: ListOrdered,
  slug: { es: "numerar-paginas-pdf", pt: "numerar-paginas-pdf", en: "add-page-numbers-to-pdf" },
  name: { es: "Numerar páginas de PDF", pt: "Numerar páginas de PDF", en: "Add page numbers to PDF" },
  description: {
    es: "Agrega números de página a tu PDF, arriba o abajo, donde prefieras.",
    pt: "Adicione números de página ao seu PDF, em cima ou embaixo, onde quiser.",
    en: "Add page numbers to your PDF, at the top or bottom, where you want them.",
  },
  keywords: {
    es: ["enumerar páginas de pdf", "poner número de página", "paginar pdf", "agregar números de página", "foliar pdf"],
    pt: ["paginar pdf", "colocar número de página", "enumerar páginas de pdf", "adicionar números de página"],
    en: ["number pdf pages", "insert page numbers", "paginate pdf", "pdf page numbering"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
