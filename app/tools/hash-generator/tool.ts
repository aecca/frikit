import { FingerprintPattern } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "hash-generator",
  category: "dev",
  icon: FingerprintPattern,
  slug: { es: "generador-de-hash", pt: "gerador-de-hash", en: "hash-generator" },
  name: { es: "Generador de hash", pt: "Gerador de hash", en: "Hash generator" },
  description: {
    es: "Calcula el hash MD5 o SHA-256 de un archivo o texto y verifícalo.",
    pt: "Calcule o hash MD5 ou SHA-256 de um arquivo ou texto e confira.",
    en: "Get the MD5 or SHA-256 hash of a file or text, and verify it.",
  },
  keywords: {
    es: ["md5", "sha256", "checksum", "suma de verificación", "verificar hash", "comprobar descarga", "sha1", "sha512"],
    pt: ["md5", "sha256", "checksum", "soma de verificação", "verificar hash", "conferir arquivo baixado", "sha1", "sha512"],
    en: ["md5", "sha256", "checksum", "verify hash", "file hash", "check download", "sha1", "sha512"],
  },
} satisfies ToolInfo;
