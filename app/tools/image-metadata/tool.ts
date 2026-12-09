import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-metadata",
  category: "images",
  icon: "map-pin-line",
  slug: { es: "quitar-metadatos-foto", pt: "remover-metadados-foto", en: "remove-photo-metadata" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
  sample: ["paisaje.jpg"],
} satisfies ToolInfo;
