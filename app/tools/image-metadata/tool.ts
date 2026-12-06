import { MapPinOff } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-metadata",
  category: "images",
  icon: MapPinOff,
  slug: { es: "quitar-metadatos-foto", pt: "remover-metadados-foto", en: "remove-photo-metadata" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
