import { WalletCards } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cbu",
  category: "documents",
  icon: WalletCards,
  slug: { es: "validar-cbu", pt: "validar-cbu-argentina", en: "argentina-cbu-validator" },
  name: { es: "Validar CBU o CVU", pt: "Validar CBU ou CVU da Argentina", en: "Argentina CBU and CVU validator" },
  description: {
    es: "Revisa si los CBU y CVU están bien escritos y de qué banco son.",
    pt: "Confira se os CBUs e CVUs estão bem escritos e de qual banco são.",
    en: "Check CBU and CVU numbers for typos and see each one's bank.",
  },
  keywords: {
    es: ["clave bancaria uniforme", "cvu", "transferencia", "dígito verificador", "banco", "argentina"],
    pt: ["cbu argentina", "cvu", "conta bancária da argentina", "transferência", "dígito verificador"],
    en: ["argentina bank account", "cvu", "bank transfer", "check digit", "bank code"],
  },
} satisfies ToolInfo;
