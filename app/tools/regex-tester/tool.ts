import { Regex } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "regex-tester",
  category: "dev",
  icon: Regex,
  slug: { es: "probar-regex", pt: "testar-regex", en: "regex-tester" },
  name: { es: "Probar regex", pt: "Testar regex", en: "Regex tester" },
  description: {
    es: "Prueba regex de JavaScript y mira cada coincidencia y grupo.",
    pt: "Teste regex de JavaScript e veja cada ocorrência e grupo.",
    en: "Test JavaScript regex and see every match and group.",
  },
  keywords: {
    es: ["expresiones regulares", "regex", "regexp", "probar expresión regular", "regex javascript", "reemplazar con regex"],
    pt: ["expressões regulares", "regex", "regexp", "testar expressão regular", "regex javascript", "substituir com regex"],
    en: ["regular expression tester", "regex", "regexp", "javascript regex", "regex replace", "regex test online"],
  },
} satisfies ToolInfo;
