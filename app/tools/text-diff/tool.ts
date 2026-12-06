import { Diff } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "text-diff",
  category: "text",
  icon: Diff,
  slug: { es: "comparar-textos", pt: "comparar-textos", en: "compare-text" },
  name: { es: "Comparar textos", pt: "Comparar textos", en: "Compare text" },
  description: {
    es: "Compara dos versiones de un texto y mira qué se agregó, quitó o cambió.",
    pt: "Compare duas versões de um texto e veja o que entrou, saiu ou mudou.",
    en: "Compare two versions of a text and see what was added, removed or changed.",
  },
  keywords: {
    es: ["diferencias entre dos textos", "comparar documentos", "encontrar cambios", "comparar dos textos online"],
    pt: ["diferenças entre dois textos", "comparar documentos", "encontrar alterações", "comparar dois textos online"],
    en: ["diff checker", "difference between two texts", "compare documents", "find changes"],
  },
} satisfies ToolInfo;
