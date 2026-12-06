import { WalletCards } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "cbu",
  category: "documents",
  icon: WalletCards,
  slug: { es: "validar-cbu", pt: "validar-cbu-argentina", en: "argentina-cbu-validator" },
} satisfies ToolInfo;
