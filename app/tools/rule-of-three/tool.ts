import { Divide } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rule-of-three",
  category: "calculators",
  icon: Divide,
  slug: { es: "regla-de-tres", pt: "regra-de-tres", en: "rule-of-three" },
  name: { es: "Regla de tres", pt: "Regra de três", en: "Rule of three" },
  description: {
    es: "Encuentra el valor que falta en una regla de tres directa o inversa.",
    pt: "Encontre o valor que falta em uma regra de três direta ou inversa.",
    en: "Find the missing value in a direct or inverse rule of three.",
  },
  keywords: {
    es: ["regla de tres simple", "regla de tres inversa", "regla de tres directa", "calcular proporción", "proporcionalidad"],
    pt: ["regra de três simples", "regra de três inversa", "regra de três direta", "calcular proporção", "proporcionalidade"],
    en: ["rule of three calculator", "inverse proportion", "direct proportion", "cross multiplication", "proportion calculator"],
  },
} satisfies ToolInfo;
