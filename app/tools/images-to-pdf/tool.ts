import { FileImage } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "images-to-pdf",
  category: "pdf",
  icon: FileImage,
  slug: { es: "jpg-a-pdf", pt: "jpg-para-pdf", en: "jpg-to-pdf" },
  input: "image",
  output: "pdf",
  layout: "workspace",
} satisfies ToolInfo;
