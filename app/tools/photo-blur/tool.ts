import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "photo-blur",
  category: "images",
  icon: "eye-slash",
  slug: { es: "difuminar-foto", pt: "borrar-foto", en: "blur-photo" },
  input: "image",
  output: "image",
  layout: "workspace",
  internet: "first-use",
} satisfies ToolInfo;
