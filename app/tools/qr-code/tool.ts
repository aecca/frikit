import { QrCode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "qr-code",
  category: "generators",
  icon: QrCode,
  slug: { es: "generador-qr", pt: "gerador-qr-code", en: "qr-code-generator" },
  name: { es: "Generador de códigos QR", pt: "Gerador de QR Code", en: "QR code generator" },
  description: {
    es: "Crea códigos QR para enlaces, wifi o WhatsApp y descárgalos en PNG o SVG.",
    pt: "Crie QR Codes para links, Wi-Fi ou WhatsApp e baixe em PNG ou SVG.",
    en: "Make QR codes for links, Wi-Fi or WhatsApp, as PNG or SVG.",
  },
  keywords: {
    es: ["código qr", "qr wifi", "qr whatsapp", "crear qr gratis"],
    pt: ["qr code", "qr code wifi", "qr code whatsapp", "criar qr code grátis"],
    en: ["qr code", "wifi qr", "whatsapp qr", "free qr maker"],
  },
  output: "image",
} satisfies ToolInfo;
