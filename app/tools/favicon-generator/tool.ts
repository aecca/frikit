import { AppWindow } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "favicon-generator",
  category: "dev",
  icon: AppWindow,
  slug: { es: "generador-favicon", pt: "gerador-favicon", en: "favicon-generator" },
  input: "image",
} satisfies ToolInfo;
