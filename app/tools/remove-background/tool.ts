import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "remove-background",
  category: "images",
  icon: "magic-wand",
  slug: { es: "quitar-fondo", pt: "remover-fundo", en: "remove-background" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
} satisfies ToolInfo;
