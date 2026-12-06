import { Stamp } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-watermark",
  category: "pdf",
  icon: Stamp,
  slug: { es: "marca-de-agua-pdf", pt: "marca-dagua-pdf", en: "watermark-pdf" },
  input: "pdf",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
