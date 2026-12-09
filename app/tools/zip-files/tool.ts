import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "zip-files",
  category: "data",
  icon: "file-zip",
  slug: { es: "archivos-zip", pt: "arquivos-zip", en: "zip-files" },
  layout: "workspace",
  sample: ["contrato.pdf", "paisaje.jpg", "ventas.csv"],
} satisfies ToolInfo;
