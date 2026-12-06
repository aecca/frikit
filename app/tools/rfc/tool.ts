import { BookUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rfc",
  category: "documents",
  icon: BookUser,
  slug: { es: "validar-rfc", pt: "validar-rfc-mexico", en: "mexico-rfc-validator" },
  name: { es: "Validar RFC", pt: "Validar RFC do México", en: "Mexico RFC validator" },
  description: {
    es: "Revisa si los RFC de México están bien escritos y si son de persona o empresa.",
    pt: "Confira se os RFCs do México estão bem escritos e se são de pessoa ou empresa.",
    en: "Check Mexican RFC numbers and whether each is a person or a company.",
  },
  keywords: {
    es: ["rfc sat", "consulta rfc", "rfc con homoclave", "homoclave", "dígito verificador", "méxico"],
    pt: ["rfc sat", "cnpj do méxico", "dígito verificador", "méxico"],
    en: ["sat", "mexico tax id", "homoclave", "check digit", "taxpayer number"],
  },
} satisfies ToolInfo;
