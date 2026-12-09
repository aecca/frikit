import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "hash-generator",
  category: "dev",
  icon: "fingerprint",
  slug: { es: "generador-de-hash", pt: "gerador-de-hash", en: "hash-generator" },
  internet: "first-use",
  sample: ["contrato.pdf"],
} satisfies ToolInfo;
