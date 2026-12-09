import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-organize",
  category: "pdf",
  icon: "squares-four",
  slug: { es: "organizar-pdf", pt: "organizar-pdf", en: "organize-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["informe.pdf"],
} satisfies ToolInfo;
