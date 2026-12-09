import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "favicon-generator",
  category: "dev",
  icon: "app-window",
  slug: { es: "generador-favicon", pt: "gerador-favicon", en: "favicon-generator" },
  layout: "workspace",
  input: "image",
  internet: "first-use",
  sample: ["logo.svg"],
} satisfies ToolInfo;
