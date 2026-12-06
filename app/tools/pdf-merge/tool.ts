import { Files } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-merge",
  category: "pdf",
  icon: Files,
  slug: { es: "unir-pdf", pt: "juntar-pdf", en: "merge-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
