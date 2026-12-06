import { SquareUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "id-photo",
  category: "images",
  icon: SquareUser,
  slug: { es: "foto-carnet", pt: "foto-3x4", en: "passport-photo" },
  input: "image",
  output: "image",
  layout: "workspace",
} satisfies ToolInfo;
