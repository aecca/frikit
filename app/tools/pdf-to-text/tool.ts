import { FileType } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-text",
  category: "pdf",
  icon: FileType,
  slug: { es: "pdf-a-texto", pt: "pdf-para-texto", en: "pdf-to-text" },
  input: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
