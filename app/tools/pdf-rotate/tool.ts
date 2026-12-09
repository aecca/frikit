import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-rotate",
  category: "pdf",
  icon: "arrows-clockwise",
  slug: { es: "rotar-pdf", pt: "girar-pdf", en: "rotate-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["informe.pdf"],
} satisfies ToolInfo;
