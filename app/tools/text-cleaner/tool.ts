import { Eraser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "text-cleaner",
  category: "text",
  icon: Eraser,
  slug: { es: "limpiar-texto", pt: "limpar-texto", en: "text-cleaner" },
  name: { es: "Limpiar texto", pt: "Limpar texto", en: "Clean up text" },
  description: {
    es: "Quita espacios dobles, líneas vacías y saltos de línea de un texto copiado.",
    pt: "Tire espaços duplos, linhas vazias e quebras de linha de um texto copiado.",
    en: "Remove double spaces, empty lines and line breaks from copied text.",
  },
  keywords: {
    es: ["quitar espacios dobles", "quitar saltos de línea", "texto copiado de pdf", "quitar tildes", "eliminar líneas vacías"],
    pt: ["remover espaços duplos", "remover quebras de linha", "texto copiado de pdf", "remover acentos", "apagar linhas vazias"],
    en: ["remove extra spaces", "remove line breaks", "text copied from pdf", "remove accents", "remove empty lines"],
  },
} satisfies ToolInfo;
