import { EyeOff } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "photo-blur",
  category: "images",
  icon: EyeOff,
  slug: { es: "difuminar-foto", pt: "borrar-foto", en: "blur-photo" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
