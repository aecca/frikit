import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-split",
  category: "pdf",
  icon: "scissors",
  slug: { es: "dividir-pdf", pt: "dividir-pdf", en: "split-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["informe.pdf"],
} satisfies ToolInfo;
