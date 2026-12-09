import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-editor",
  category: "pdf",
  icon: "pencil-simple-line",
  slug: { es: "editor-pdf", pt: "editor-pdf", en: "pdf-editor" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
  internet: "first-use",
  sample: ["solicitud.pdf"],
} satisfies ToolInfo;
