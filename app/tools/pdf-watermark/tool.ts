import { Stamp } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-watermark",
  category: "pdf",
  icon: Stamp,
  slug: { es: "marca-de-agua-pdf", pt: "marca-dagua-pdf", en: "watermark-pdf" },
  name: { es: "Marca de agua en PDF", pt: "Marca d’água em PDF", en: "Watermark PDF" },
  description: {
    es: "Estampa un texto como «CONFIDENCIAL» en todas las páginas.",
    pt: "Carimbe um texto como “CONFIDENCIAL” em todas as páginas.",
    en: "Stamp a text like “CONFIDENTIAL” across every page.",
  },
  keywords: {
    es: ["agregar marca de agua a pdf", "sello de agua en pdf", "poner confidencial en pdf", "marcar como borrador"],
    pt: ["adicionar marca d’água em pdf", "carimbo em pdf", "marcar pdf como confidencial"],
    en: ["add watermark to pdf", "stamp pdf", "confidential watermark", "draft watermark"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
