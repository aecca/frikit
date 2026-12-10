import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "excel-to-pdf",
  category: "pdf",
  icon: "file-spreadsheet",
  slug: { es: "excel-a-pdf", pt: "excel-para-pdf", en: "excel-to-pdf" },
  output: "pdf",
  layout: "workspace",
  sample: ["presupuesto.xlsx"],
} satisfies ToolInfo;
