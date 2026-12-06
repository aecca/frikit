import { RotateCwSquare } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-rotate",
  category: "images",
  icon: RotateCwSquare,
  slug: { es: "rotar-imagen", pt: "girar-imagem", en: "rotate-image" },
  layout: "workspace",
  input: "image",
  output: "image",
} satisfies ToolInfo;
