import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-word",
  category: "pdf",
  icon: "file-doc",
  slug: { es: "pdf-a-word", pt: "pdf-para-word", en: "pdf-to-word" },
  layout: "workspace",
  input: "pdf",
  output: "pdf",
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
