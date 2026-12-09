import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-page-numbers",
  category: "pdf",
  icon: "list-numbers",
  slug: { es: "numerar-paginas-pdf", pt: "numerar-paginas-pdf", en: "add-page-numbers-to-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["informe.pdf"],
} satisfies ToolInfo;
