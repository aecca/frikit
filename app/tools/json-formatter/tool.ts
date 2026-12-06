import { Braces } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "json-formatter",
  category: "dev",
  icon: Braces,
  slug: { es: "formatear-json", pt: "formatar-json", en: "json-formatter" },
  name: { es: "Formatear JSON", pt: "Formatar JSON", en: "JSON formatter" },
  description: {
    es: "Formatea, minifica y valida JSON, y ve en qué línea está el error.",
    pt: "Formate, minifique e valide JSON, e veja em que linha está o erro.",
    en: "Format, minify and validate JSON, and see exactly where it breaks.",
  },
  keywords: {
    es: ["validar json", "minificar json", "embellecer json", "ordenar json", "visor json", "json con error"],
    pt: ["validar json", "minificar json", "formatador json", "ordenar json", "visualizar json", "json com erro"],
    en: ["json validator", "json beautifier", "pretty print json", "minify json", "json lint", "json viewer"],
  },
} satisfies ToolInfo;
