import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-palette",
  category: "images",
  icon: "eyedropper",
  slug: { es: "paleta-colores", pt: "paleta-cores", en: "image-palette" },
  layout: "workspace",
  input: "image",
  internet: "first-use",
  sample: ["paisaje.jpg"],
} satisfies ToolInfo;
