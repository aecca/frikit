import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-excel",
  category: "pdf",
  icon: "file-xls",
  slug: { es: "pdf-a-excel", pt: "pdf-para-excel", en: "pdf-to-excel" },
  layout: "workspace",
  input: "pdf",
  internet: "first-use",
  sample: ["estado-de-cuenta.pdf"],
} satisfies ToolInfo;
