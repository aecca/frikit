import { FileSpreadsheet } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-excel",
  category: "pdf",
  icon: FileSpreadsheet,
  slug: { es: "pdf-a-excel", pt: "pdf-para-excel", en: "pdf-to-excel" },
  layout: "workspace",
  input: "pdf",
} satisfies ToolInfo;
