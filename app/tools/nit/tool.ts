import { BadgeCheck } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "nit",
  category: "documents",
  icon: BadgeCheck,
  slug: { es: "validar-nit", pt: "validar-nit-colombia", en: "colombia-nit-validator" },
  name: { es: "Validar NIT y calcular dígito de verificación", pt: "Validar NIT da Colômbia", en: "Colombia NIT validator" },
  description: {
    es: "Revisa los NIT de Colombia y calcula el dígito de verificación que les falte.",
    pt: "Confira os NITs da Colômbia e calcule o dígito verificador quando faltar.",
    en: "Check Colombia NIT numbers and work out the check digit when it's missing.",
  },
  keywords: {
    es: ["dígito de verificación nit", "calcular dv", "consulta nit", "rut dian", "colombia", "documentos"],
    pt: ["nit colômbia", "dígito verificador", "dian", "cnpj colombiano"],
    en: ["colombia tax id", "nit check digit", "dv calculator", "dian", "taxpayer number"],
  },
} satisfies ToolInfo;
