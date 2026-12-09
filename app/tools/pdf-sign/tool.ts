import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-sign",
  category: "pdf",
  icon: "signature",
  slug: { es: "firmar-pdf", pt: "assinar-pdf", en: "sign-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
