import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-xml",
  category: "documents",
  icon: "receipt-x",
  slug: { es: "ver-factura-xml", pt: "ver-fatura-xml", en: "e-invoice-xml-viewer" },
  layout: "workspace",
  input: "xml",
  output: "pdf",
  countries: ["PE", "MX", "CO", "BR", "CL", "EC"],
  sample: {
    PE: ["factura-peru.xml"],
    MX: ["cfdi-mexico.xml"],
    CO: ["factura-colombia.xml"],
    BR: ["nfe-brasil.xml"],
    CL: ["factura-chile.xml"],
    EC: ["factura-ecuador.xml"],
    any: ["factura-peru.xml"],
  },
} satisfies ToolInfo;
