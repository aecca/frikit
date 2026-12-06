import { LayoutGrid } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-organize",
  category: "pdf",
  icon: LayoutGrid,
  slug: { es: "organizar-pdf", pt: "organizar-pdf", en: "organize-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
