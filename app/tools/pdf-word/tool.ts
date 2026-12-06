import { FileType2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-word",
  category: "pdf",
  icon: FileType2,
  slug: { es: "pdf-a-word", pt: "pdf-para-word", en: "pdf-to-word" },
  layout: "workspace",
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
