import { WholeWord } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "word-counter",
  category: "text",
  icon: WholeWord,
  slug: { es: "contar-palabras", pt: "contar-palavras", en: "word-counter" },
} satisfies ToolInfo;
