import { Table2 } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "table-viewer",
  category: "data",
  icon: Table2,
  slug: { es: "visor-csv-excel", pt: "visualizador-csv-excel", en: "csv-excel-viewer" },
  layout: "workspace",
} satisfies ToolInfo;
