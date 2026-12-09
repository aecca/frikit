import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-compress",
  category: "pdf",
  icon: "arrows-in-simple",
  slug: { es: "comprimir-pdf", pt: "comprimir-pdf", en: "compress-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato-escaneado.pdf"],
} satisfies ToolInfo;
