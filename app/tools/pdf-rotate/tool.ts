import { RotateCw } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-rotate",
  category: "pdf",
  icon: RotateCw,
  slug: { es: "rotar-pdf", pt: "girar-pdf", en: "rotate-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
