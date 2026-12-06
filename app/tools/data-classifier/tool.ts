import { Tags } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "data-classifier",
  category: "data",
  icon: Tags,
  slug: { es: "clasificar-datos", pt: "classificar-dados", en: "data-classifier" },
  layout: "workspace",
} satisfies ToolInfo;
