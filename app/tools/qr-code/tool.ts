import { QrCode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "qr-code",
  category: "generators",
  icon: QrCode,
  slug: { es: "generador-qr", pt: "gerador-qr-code", en: "qr-code-generator" },
  output: "image",
} satisfies ToolInfo;
