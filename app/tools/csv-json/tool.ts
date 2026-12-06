import { Sheet } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "csv-json",
  category: "dev",
  icon: Sheet,
  slug: { es: "csv-a-json", pt: "csv-para-json", en: "csv-to-json" },
  name: { es: "Convertir CSV y JSON", pt: "Converter CSV e JSON", en: "CSV and JSON converter" },
  description: {
    es: "Pasa un CSV a JSON, o un JSON a CSV listo para Excel.",
    pt: "Converta CSV em JSON, ou JSON em CSV pronto para o Excel.",
    en: "Turn CSV into JSON, or JSON into a CSV ready for Excel.",
  },
  keywords: {
    es: ["json a csv", "csv a json", "excel a json", "json a excel", "convertir csv", "tabla a json"],
    pt: ["json para csv", "csv para json", "excel para json", "json para excel", "converter csv", "tabela para json"],
    en: ["json to csv", "csv to json", "excel to json", "json to excel", "convert csv", "table to json"],
  },
} satisfies ToolInfo;
