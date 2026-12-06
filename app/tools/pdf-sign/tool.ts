import { Signature } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-sign",
  category: "pdf",
  icon: Signature,
  slug: { es: "firmar-pdf", pt: "assinar-pdf", en: "sign-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
