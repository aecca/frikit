import { Landmark } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "roman-numerals",
  category: "calculators",
  icon: Landmark,
  slug: { es: "numeros-romanos", pt: "numeros-romanos", en: "roman-numerals" },
  name: { es: "Números romanos", pt: "Números romanos", en: "Roman numerals" },
  description: {
    es: "Convierte números del 1 al 3999 a números romanos y al revés.",
    pt: "Converta números de 1 a 3999 em números romanos e vice-versa.",
    en: "Convert numbers from 1 to 3999 to Roman numerals and back.",
  },
  keywords: {
    es: ["convertir números romanos", "qué número es", "siglo en números romanos", "año en números romanos"],
    pt: ["converter números romanos", "algarismos romanos", "que número é", "século em números romanos"],
    en: ["roman numeral converter", "roman numerals to numbers", "what number is", "year in roman numerals"],
  },
} satisfies ToolInfo;
