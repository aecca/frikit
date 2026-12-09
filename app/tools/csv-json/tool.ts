import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "csv-json",
  category: "data",
  icon: "file-csv",
  slug: { es: "csv-a-json", pt: "csv-para-json", en: "csv-to-json" },
  layout: "workspace",
  internet: "first-use",
  sample: ["ventas.csv"],
} satisfies ToolInfo;
