import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "id-photo",
  category: "images",
  icon: "camera",
  slug: { es: "foto-carnet", pt: "foto-3x4", en: "passport-photo" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
} satisfies ToolInfo;
