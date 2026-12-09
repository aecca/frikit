import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-merge",
  category: "pdf",
  icon: "files",
  slug: { es: "unir-pdf", pt: "juntar-pdf", en: "merge-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf", "anexo.pdf"],
} satisfies ToolInfo;
