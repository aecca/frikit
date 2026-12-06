import { IdCardLanyard } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cuit",
  category: "documents",
  icon: IdCardLanyard,
  slug: { es: "validar-cuit", pt: "validar-cuit-argentina", en: "argentina-cuit-validator" },
  name: { es: "Validar CUIT o CUIL", pt: "Validar CUIT ou CUIL da Argentina", en: "Argentina CUIT and CUIL validator" },
  description: {
    es: "Revisa si los CUIT y CUIL están bien escritos y si son de persona o de empresa.",
    pt: "Confira se os CUITs e CUILs são válidos e se são de pessoa ou empresa.",
    en: "Check CUIT and CUIL numbers for typos and see if each is a person or a company.",
  },
  keywords: {
    es: ["consulta cuit", "cuil", "dígito verificador", "arca", "afip", "argentina", "documentos"],
    pt: ["cuit argentina", "cuil", "dígito verificador", "arca", "afip", "cpf argentino"],
    en: ["argentina tax id", "cuil", "check digit", "arca", "afip", "taxpayer number"],
  },
} satisfies ToolInfo;
