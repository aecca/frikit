import { Scissors } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-split",
  category: "pdf",
  icon: Scissors,
  slug: { es: "dividir-pdf", pt: "dividir-pdf", en: "split-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
