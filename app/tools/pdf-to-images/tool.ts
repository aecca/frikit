import { Images } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-images",
  category: "pdf",
  icon: Images,
  slug: { es: "pdf-a-jpg", pt: "pdf-para-jpg", en: "pdf-to-jpg" },
  input: "pdf",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
