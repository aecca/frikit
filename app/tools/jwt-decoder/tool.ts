import { KeySquare } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "jwt-decoder",
  category: "dev",
  icon: KeySquare,
  slug: { es: "decodificar-jwt", pt: "decodificar-jwt", en: "jwt-decoder" },
  name: { es: "Decodificar JWT", pt: "Decodificar JWT", en: "JWT decoder" },
  description: {
    es: "Mira qué dice un JWT y cuándo vence, sin enviarlo a nadie.",
    pt: "Veja o que um JWT diz e quando expira, sem enviá-lo a ninguém.",
    en: "See what a JWT says and when it expires, without sending it out.",
  },
  keywords: {
    es: ["jwt", "token jwt", "leer jwt", "json web token", "token vencido", "bearer token"],
    pt: ["jwt", "token jwt", "ler jwt", "json web token", "token expirado", "bearer token"],
    en: ["jwt", "jwt token", "read jwt", "json web token", "token expiry", "bearer token"],
  },
} satisfies ToolInfo;
