import { Smartphone } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "heic-to-jpg",
  category: "images",
  icon: Smartphone,
  slug: { es: "heic-a-jpg", pt: "heic-para-jpg", en: "heic-to-jpg" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
