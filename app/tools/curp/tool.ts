import { FileUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "curp",
  category: "documents",
  icon: FileUser,
  slug: { es: "validar-curp", pt: "validar-curp-mexico", en: "mexico-curp-validator" },
  name: { es: "Validar CURP", pt: "Validar CURP do México", en: "Mexico CURP validator" },
  description: {
    es: "Revisa si las CURP están bien escritas y mira la fecha y el lugar de nacimiento.",
    pt: "Confira se as CURPs estão bem escritas e veja a data e o local de nascimento.",
    en: "Check Mexico CURP numbers for typos and see each one's birth date and place.",
  },
  keywords: {
    es: ["consulta curp", "curp renapo", "verificar curp", "dígito verificador", "méxico"],
    pt: ["curp renapo", "cpf do méxico", "dígito verificador", "méxico"],
    en: ["renapo", "mexico id number", "population registry", "check digit"],
  },
} satisfies ToolInfo;
