import { Building } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cnpj",
  category: "documents",
  icon: Building,
  slug: { es: "validar-cnpj", pt: "validar-cnpj", en: "brazil-cnpj-validator" },
  name: { es: "Validar CNPJ de Brasil", pt: "Validar CNPJ", en: "Brazil CNPJ validator" },
  description: {
    es: "Revisa si los CNPJ de Brasil están bien escritos, incluso los nuevos con letras.",
    pt: "Confira se os CNPJs estão bem escritos, inclusive os novos com letras.",
    en: "Check Brazil CNPJ numbers for typos, including the new ones with letters.",
  },
  keywords: {
    es: ["cnpj alfanumérico", "ruc de brasil", "dígito verificador", "receita federal", "documentos"],
    pt: ["cnpj alfanumérico", "consultar cnpj", "dígito verificador", "matriz e filial", "receita federal"],
    en: ["alphanumeric cnpj", "brazil company tax id", "check digit", "receita federal"],
  },
} satisfies ToolInfo;
