import { ArrowDownAZ } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "sort-lines",
  category: "text",
  icon: ArrowDownAZ,
  slug: { es: "ordenar-alfabeticamente", pt: "ordem-alfabetica", en: "sort-alphabetically" },
  name: { es: "Ordenar lista", pt: "Ordenar lista", en: "Sort list" },
  description: {
    es: "Ordena una lista de la A a la Z o por número y quita las líneas repetidas.",
    pt: "Coloque uma lista em ordem de A a Z ou por número e remova as repetidas.",
    en: "Sort a list from A to Z or by number and remove duplicate lines.",
  },
  keywords: {
    es: ["ordenar alfabéticamente", "quitar duplicados", "eliminar repetidos", "orden alfabético", "ordenar al azar"],
    pt: ["colocar em ordem alfabética", "remover duplicados", "remover linhas repetidas", "embaralhar lista"],
    en: ["alphabetize list", "remove duplicate lines", "sort lines", "randomize list", "alphabetical order"],
  },
} satisfies ToolInfo;
