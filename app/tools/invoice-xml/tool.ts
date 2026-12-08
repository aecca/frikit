import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-xml",
  category: "documents",
  icon: "receipt-x",
  slug: { es: "ver-factura-xml", pt: "ver-fatura-xml", en: "e-invoice-xml-viewer" },
  layout: "workspace",
  input: "xml",
  countries: ["PE", "MX", "CO", "BR", "CL", "EC"],
} satisfies ToolInfo;
