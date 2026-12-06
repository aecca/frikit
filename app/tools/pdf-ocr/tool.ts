import { FileScan } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-ocr",
  category: "pdf",
  icon: FileScan,
  slug: { es: "ocr-pdf", pt: "ocr-pdf", en: "ocr-pdf" },
  layout: "workspace",
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
