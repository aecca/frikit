import { Banknote } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "clabe",
  category: "documents",
  icon: Banknote,
  slug: { es: "validar-clabe", pt: "validar-clabe-mexico", en: "mexico-clabe-validator" },
  name: { es: "Validar CLABE", pt: "Validar CLABE do México", en: "Mexico CLABE validator" },
  description: {
    es: "Revisa si las CLABE están bien escritas y de qué banco y plaza son.",
    pt: "Confira se as CLABEs estão bem escritas e de que banco e praça são.",
    en: "Check CLABE numbers for typos and see each one's bank and city.",
  },
  keywords: {
    es: ["clabe interbancaria", "cuenta clabe", "spei", "dígito verificador", "banco", "méxico"],
    pt: ["clabe méxico", "conta bancária do méxico", "spei", "dígito verificador", "banco"],
    en: ["mexico bank account", "clabe number", "spei", "check digit", "bank code"],
  },
} satisfies ToolInfo;
