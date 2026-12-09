import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-watermark",
  category: "pdf",
  icon: "seal",
  slug: { es: "marca-de-agua-pdf", pt: "marca-dagua-pdf", en: "watermark-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
