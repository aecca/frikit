import { LockOpen } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-unlock",
  category: "pdf",
  icon: LockOpen,
  slug: { es: "desbloquear-pdf", pt: "desbloquear-pdf", en: "unlock-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
