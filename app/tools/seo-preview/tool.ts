import { Globe } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "seo-preview",
  category: "dev",
  icon: Globe,
  slug: { es: "previsualizar-seo-og", pt: "visualizar-seo-og", en: "seo-serp-preview" },
  layout: "workspace",
} satisfies ToolInfo;
