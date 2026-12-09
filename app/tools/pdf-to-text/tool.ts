import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-text",
  category: "pdf",
  icon: "file-text",
  slug: { es: "pdf-a-texto", pt: "pdf-para-texto", en: "pdf-to-text" },
  input: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
