import { ListOrdered } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-page-numbers",
  category: "pdf",
  icon: ListOrdered,
  slug: { es: "numerar-paginas-pdf", pt: "numerar-paginas-pdf", en: "add-page-numbers-to-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
