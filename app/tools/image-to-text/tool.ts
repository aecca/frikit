import { ScanText } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-to-text",
  category: "text",
  icon: ScanText,
  slug: { es: "imagen-a-texto", pt: "imagem-para-texto", en: "image-to-text" },
  layout: "workspace",
  input: "image",
} satisfies ToolInfo;
