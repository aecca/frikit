import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "data-classifier",
  category: "data",
  icon: "tag",
  slug: { es: "clasificar-datos", pt: "classificar-dados", en: "data-classifier" },
  layout: "workspace",
  input: "pdf",
  internet: "first-use",
  sample: ["gastos.csv"],
} satisfies ToolInfo;
