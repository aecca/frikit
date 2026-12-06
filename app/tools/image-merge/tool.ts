import { Columns2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-merge",
  category: "images",
  icon: Columns2,
  slug: { es: "unir-imagenes", pt: "juntar-imagens", en: "merge-images" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
