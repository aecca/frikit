import { CircleUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cedula-ec",
  category: "documents",
  icon: CircleUser,
  slug: { es: "validar-cedula-ecuador", pt: "validar-cedula-equador", en: "ecuador-cedula-validator" },
  name: { es: "Validar cédula o RUC de Ecuador", pt: "Validar cédula ou RUC do Equador", en: "Ecuador cédula and RUC validator" },
  description: {
    es: "Revisa cédulas y RUC de Ecuador y si son de persona o de empresa.",
    pt: "Confira cédulas e RUCs do Equador e se são de pessoa ou de empresa.",
    en: "Check Ecuador cédulas and RUCs and tell people from companies.",
  },
  keywords: {
    es: ["cédula ecuatoriana", "ruc ecuador", "consulta ruc", "sri", "dígito verificador", "ecuador", "documentos"],
    pt: ["cédula equatoriana", "ruc equador", "sri", "dígito verificador", "cpf do equador"],
    en: ["ecuador id number", "ecuador tax id", "ruc", "sri", "check digit"],
  },
} satisfies ToolInfo;
