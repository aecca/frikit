import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "invoice-generator",
  category: "documents",
  icon: "invoice",
  slug: { es: "crear-cotizacion", pt: "criar-orcamento", en: "invoice-generator" },
  layout: "workspace",
  output: "pdf",
  internet: "first-use",
} satisfies ToolInfo;
