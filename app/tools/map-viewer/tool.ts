import { Map } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "map-viewer",
  category: "data",
  icon: Map,
  slug: { es: "visor-mapas-geojson", pt: "visualizador-mapas-geojson", en: "geojson-gpx-map-viewer" },
  layout: "workspace",
} satisfies ToolInfo;
