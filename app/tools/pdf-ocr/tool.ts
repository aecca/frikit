import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-ocr",
  category: "pdf",
  icon: "file-magnifying-glass",
  slug: { es: "ocr-pdf", pt: "ocr-pdf", en: "ocr-pdf" },
  layout: "workspace",
  input: "pdf",
  output: "pdf",
  internet: "first-use",
  sample: ["contrato-escaneado.pdf"],
} satisfies ToolInfo;
