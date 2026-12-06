import { UserRoundCheck } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cpf",
  category: "documents",
  icon: UserRoundCheck,
  slug: { es: "validar-cpf", pt: "validar-cpf", en: "brazil-cpf-validator" },
  name: { es: "Validar CPF de Brasil", pt: "Validar CPF", en: "Brazil CPF validator" },
  description: {
    es: "Revisa si los CPF de Brasil están bien escritos y dónde se registró cada uno.",
    pt: "Confira se os CPFs estão bem escritos e veja onde cada um foi cadastrado.",
    en: "Check Brazil CPF numbers for typos and see where each one was registered.",
  },
  keywords: {
    es: ["cpf brasil", "dni de brasil", "dígito verificador", "receita federal", "documentos"],
    pt: ["consultar cpf", "cpf válido", "dígito verificador", "receita federal", "região fiscal"],
    en: ["brazil tax id", "brazilian taxpayer number", "check digit", "receita federal"],
  },
} satisfies ToolInfo;
