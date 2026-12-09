import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-compare",
  category: "pdf",
  icon: "git-diff",
  slug: { es: "comparar-pdf", pt: "comparar-pdf", en: "compare-pdf" },
  input: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf", "contrato-revisado.pdf"],
} satisfies ToolInfo;
