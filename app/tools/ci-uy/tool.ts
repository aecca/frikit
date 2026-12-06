import { ScanFace } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ci-uy",
  category: "documents",
  icon: ScanFace,
  slug: { es: "validar-cedula-uruguay", pt: "validar-cedula-uruguai", en: "uruguay-ci-validator" },
  name: { es: "Validar cédula de Uruguay", pt: "Validar cédula do Uruguai", en: "Uruguay CI validator" },
  description: {
    es: "Revisa si las cédulas de Uruguay están bien escritas.",
    pt: "Confira se as cédulas do Uruguai estão bem escritas.",
    en: "Check Uruguay ID card numbers for typos, with or without dots.",
  },
  keywords: {
    es: ["ci uruguay", "cédula de identidad", "dígito verificador", "uruguay", "documentos"],
    pt: ["ci uruguai", "cédula uruguaia", "dígito verificador", "cpf do uruguai"],
    en: ["uruguay id number", "cedula de identidad", "ci", "check digit"],
  },
} satisfies ToolInfo;
