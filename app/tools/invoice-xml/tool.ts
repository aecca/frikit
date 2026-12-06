import { ReceiptText } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-xml",
  category: "documents",
  icon: ReceiptText,
  slug: { es: "ver-factura-xml", pt: "ver-fatura-xml", en: "e-invoice-xml-viewer" },
  name: { es: "Ver factura electrónica XML", pt: "Ver fatura eletrônica XML", en: "E-invoice XML viewer" },
  description: {
    es: "Abre facturas XML de SUNAT, SAT (CFDI) y DIAN y pásalas a PDF o Excel.",
    pt: "Abra faturas XML da SUNAT, SAT e DIAN e converta em PDF ou Excel.",
    en: "Open SUNAT, SAT (CFDI) and DIAN XML invoices and turn them into PDF or Excel.",
  },
  keywords: {
    es: [
      "visor cfdi",
      "xml a pdf",
      "ver xml de factura",
      "convertir xml a pdf",
      "cfdi a pdf",
      "factura electrónica sunat",
      "xml dian a pdf",
      "abrir archivo xml",
      "xml a excel",
    ],
    pt: ["visualizar xml de fatura", "converter xml em pdf", "cfdi", "sunat", "dian", "xml para excel"],
    en: ["cfdi viewer", "xml to pdf", "sunat xml", "dian xml", "e-invoice viewer", "xml invoice to excel"],
  },
  input: "xml",
} satisfies ToolInfo;
