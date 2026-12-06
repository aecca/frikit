import { Hash } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "uuid-generator",
  category: "dev",
  icon: Hash,
  slug: { es: "generador-de-uuid", pt: "gerador-de-uuid", en: "uuid-generator" },
  name: { es: "Generador de UUID", pt: "Gerador de UUID", en: "UUID generator" },
  description: {
    es: "Genera UUID v4 o v7, uno o hasta mil a la vez.",
    pt: "Gere UUIDs v4 ou v7, um ou até mil de uma vez.",
    en: "Generate v4 or v7 UUIDs, one or up to a thousand at once.",
  },
  keywords: {
    es: ["guid", "uuid v4", "uuid v7", "identificador único", "generar uuid", "uuid aleatorio"],
    pt: ["guid", "uuid v4", "uuid v7", "identificador único", "gerar uuid", "uuid aleatório"],
    en: ["guid generator", "uuid v4", "uuid v7", "random uuid", "unique id", "generate uuid"],
  },
} satisfies ToolInfo;
