import { FingerprintPattern } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "hash-generator",
  category: "dev",
  icon: FingerprintPattern,
  slug: { es: "generador-de-hash", pt: "gerador-de-hash", en: "hash-generator" },
} satisfies ToolInfo;
