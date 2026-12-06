import { Workflow } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "diagram-editor",
  category: "dev",
  icon: Workflow,
  slug: { es: "editor-diagramas", pt: "editor-diagramas", en: "diagram-editor" },
  layout: "workspace",
} satisfies ToolInfo;
