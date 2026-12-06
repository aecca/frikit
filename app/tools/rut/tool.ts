import { Contact } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "rut",
  category: "documents",
  icon: Contact,
  slug: { es: "validar-rut", pt: "validar-rut-chile", en: "chile-rut-validator" },
  name: { es: "Validar RUT", pt: "Validar RUT do Chile", en: "Chile RUT validator" },
  description: {
    es: "Revisa si los RUT de Chile están bien escritos, con o sin puntos y guion.",
    pt: "Confira se os RUTs do Chile estão bem escritos, com ou sem pontos e hífen.",
    en: "Check Chile RUT numbers for typos, with or without dots and a hyphen.",
  },
  keywords: {
    es: ["consulta rut", "run", "rut chileno", "dígito verificador", "sii", "chile", "documentos"],
    pt: ["rut chileno", "run", "dígito verificador", "sii", "cpf chileno"],
    en: ["chile tax id", "run", "check digit", "sii", "taxpayer number"],
  },
} satisfies ToolInfo;
