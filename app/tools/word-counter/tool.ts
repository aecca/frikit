import { WholeWord } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "word-counter",
  category: "text",
  icon: WholeWord,
  slug: { es: "contar-palabras", pt: "contar-palavras", en: "word-counter" },
  name: { es: "Contador de palabras", pt: "Contador de palavras", en: "Word counter" },
  description: {
    es: "Cuenta palabras, caracteres, oraciones y párrafos, y el tiempo de lectura.",
    pt: "Conte palavras, caracteres, frases e parágrafos e veja o tempo de leitura.",
    en: "Count words, characters, sentences and paragraphs, and see the reading time.",
  },
  keywords: {
    es: ["contar caracteres", "contador de letras", "caracteres con espacios", "tiempo de lectura"],
    pt: ["contar caracteres", "contador de letras", "caracteres com espaços", "tempo de leitura"],
    en: ["character counter", "letter count", "characters with spaces", "reading time"],
  },
} satisfies ToolInfo;
