import { IdCard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ruc",
  category: "documents",
  icon: IdCard,
  slug: { es: "validar-ruc", pt: "validar-ruc-peru", en: "peru-ruc-validator" },
  name: { es: "Validar RUC", pt: "Validar RUC do Peru", en: "Peru RUC validator" },
  description: {
    es: "Revisa si los RUC de Perú están bien escritos y si son de empresa o de persona.",
    pt: "Confira se os RUCs do Peru são válidos e se são de empresa ou pessoa.",
    en: "Check Peru RUC numbers for typos and see if each one is a company or a person.",
  },
  keywords: {
    es: ["ruc sunat", "consulta ruc", "dígito verificador", "perú", "documentos"],
    pt: ["ruc sunat", "dígito verificador", "peru", "cnpj do peru"],
    en: ["sunat", "peru tax id", "check digit", "taxpayer number"],
  },
} satisfies ToolInfo;
