import { Letters } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "number-to-words",
  category: "documents",
  icon: Letters,
  slug: { es: "numeros-a-letras", pt: "numero-por-extenso", en: "number-to-words" },
  name: { es: "Números a letras", pt: "Número por extenso", en: "Number to words" },
  description: {
    es: "Escribe montos en letras para facturas, recibos y cheques.",
    pt: "Escreva valores por extenso para notas, recibos e cheques.",
    en: "Write amounts in words for invoices, receipts and checks.",
  },
  keywords: {
    es: [
      "convertir números a letras",
      "número a letras",
      "monto en letras",
      "cantidad con letra",
      "importe en letras para factura",
      "son soles en letras",
      "llenar un cheque",
    ],
    pt: ["valor por extenso", "escrever número por extenso", "número em palavras", "preencher cheque", "reais por extenso"],
    en: ["amount in words", "write a check", "number to text", "spell out numbers", "dollars in words"],
  },
} satisfies ToolInfo;
