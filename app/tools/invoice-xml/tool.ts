import { ReceiptText } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-xml",
  category: "documents",
  icon: ReceiptText,
  slug: { es: "ver-factura-xml", pt: "ver-fatura-xml", en: "e-invoice-xml-viewer" },
  layout: "workspace",
  input: "xml",
} satisfies ToolInfo;
