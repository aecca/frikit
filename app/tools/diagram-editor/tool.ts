import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "diagram-editor",
  category: "dev",
  icon: "flow-arrow",
  slug: { es: "editor-diagramas", pt: "editor-diagramas", en: "diagram-editor" },
  layout: "workspace",
  output: "image",
  internet: "first-use",
} satisfies ToolInfo;
