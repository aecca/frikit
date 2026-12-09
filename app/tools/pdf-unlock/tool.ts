import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-unlock",
  category: "pdf",
  icon: "lock-key-open",
  slug: { es: "desbloquear-pdf", pt: "desbloquear-pdf", en: "unlock-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato-restringido.pdf"],
} satisfies ToolInfo;
