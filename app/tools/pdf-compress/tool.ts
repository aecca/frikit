import { Minimize2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-compress",
  category: "pdf",
  icon: Minimize2,
  slug: { es: "comprimir-pdf", pt: "comprimir-pdf", en: "compress-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
