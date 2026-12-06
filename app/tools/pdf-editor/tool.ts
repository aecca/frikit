import { FilePenLine } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-editor",
  category: "pdf",
  icon: FilePenLine,
  slug: { es: "editor-pdf", pt: "editor-pdf", en: "pdf-editor" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
