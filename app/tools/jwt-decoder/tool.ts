import { KeySquare } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "jwt-decoder",
  category: "dev",
  icon: KeySquare,
  slug: { es: "decodificar-jwt", pt: "decodificar-jwt", en: "jwt-decoder" },
} satisfies ToolInfo;
