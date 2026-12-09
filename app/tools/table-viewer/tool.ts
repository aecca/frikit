import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "table-viewer",
  category: "data",
  icon: "table",
  slug: { es: "visor-csv-excel", pt: "visualizador-csv-excel", en: "csv-excel-viewer" },
  layout: "workspace",
  sample: ["ventas.xlsx"],
} satisfies ToolInfo;
