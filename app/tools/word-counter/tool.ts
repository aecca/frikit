import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "word-counter",
  category: "text",
  icon: "article",
  slug: { es: "contar-palabras", pt: "contar-palavras", en: "word-counter" },
} satisfies ToolInfo;
