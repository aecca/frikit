import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "svg-converter",
  category: "images",
  icon: "bezier-curve",
  slug: { es: "convertir-svg", pt: "converter-svg", en: "svg-converter" },
  layout: "workspace",
  input: "image",
  output: "image",
} satisfies ToolInfo;
