import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cv-builder",
  category: "documents",
  icon: "briefcase",
  layout: "workspace",
  output: "pdf",
  slug: {
    es: "generador-cv-pdf",
    pt: "gerador-curriculo-pdf",
    en: "ats-resume-pdf-builder",
  },
} satisfies ToolInfo;
