import { CaseSensitive } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "case-converter",
  category: "text",
  icon: CaseSensitive,
  slug: { es: "convertir-mayusculas-minusculas", pt: "converter-maiusculas-minusculas", en: "case-converter" },
  name: { es: "Mayúsculas y minúsculas", pt: "Maiúsculas e minúsculas", en: "Case converter" },
  description: {
    es: "Cambia un texto a mayúsculas, minúsculas o tipo oración con un clic.",
    pt: "Mude um texto para maiúsculas, minúsculas ou tipo frase com um clique.",
    en: "Switch text to uppercase, lowercase or sentence case in one click.",
  },
  keywords: {
    es: ["convertir a mayúsculas", "pasar a minúsculas", "tipo oración", "capitalizar texto"],
    pt: ["converter para maiúsculas", "passar para minúsculas", "primeira letra maiúscula", "capitalizar texto"],
    en: ["uppercase converter", "lowercase converter", "sentence case", "capitalize text", "title case"],
  },
} satisfies ToolInfo;
