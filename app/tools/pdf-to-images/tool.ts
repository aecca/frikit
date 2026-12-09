import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-images",
  category: "pdf",
  icon: "images",
  slug: { es: "pdf-a-jpg", pt: "pdf-para-jpg", en: "pdf-to-jpg" },
  input: "pdf",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["informe.pdf"],
} satisfies ToolInfo;
