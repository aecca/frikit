import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-protect",
  category: "pdf",
  icon: "lock-key",
  slug: { es: "proteger-pdf", pt: "proteger-pdf", en: "protect-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
