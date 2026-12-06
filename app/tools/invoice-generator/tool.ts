import { ReceiptText } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-generator",
  category: "documents",
  icon: ReceiptText,
  slug: { es: "crear-cotizacion", pt: "criar-orcamento", en: "invoice-generator" },
  layout: "workspace",
  output: "pdf",
} satisfies ToolInfo;
