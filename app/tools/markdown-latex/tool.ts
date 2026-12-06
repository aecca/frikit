import { Sigma } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "markdown-latex",
  category: "text",
  icon: Sigma,
  slug: { es: "editor-markdown-latex", pt: "editor-markdown-latex", en: "markdown-latex-editor" },
  layout: "workspace",
} satisfies ToolInfo;
