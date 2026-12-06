import { ScanQrCode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "qr-scanner",
  category: "generators",
  icon: ScanQrCode,
  slug: { es: "lector-qr", pt: "leitor-qr-code", en: "qr-code-scanner" },
  layout: "workspace",
  input: "image",
} satisfies ToolInfo;
