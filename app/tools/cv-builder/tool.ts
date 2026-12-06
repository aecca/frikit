import { FileUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "cv-builder",
  category: "documents",
  icon: FileUser,
  layout: "workspace",
  output: "pdf",
  slug: {
    es: "generador-cv-pdf",
    pt: "gerador-curriculo-pdf",
    en: "ats-resume-pdf-builder",
  },
};
