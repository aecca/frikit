import { FileLock } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-protect",
  category: "pdf",
  icon: FileLock,
  slug: { es: "proteger-pdf", pt: "proteger-pdf", en: "protect-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
