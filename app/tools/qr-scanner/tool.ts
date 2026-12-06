import { ScanQrCode } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "qr-scanner",
  category: "generators",
  icon: ScanQrCode,
  slug: { es: "lector-qr", pt: "leitor-qr-code", en: "qr-code-scanner" },
  name: { es: "Lector de códigos QR", pt: "Leitor de QR Code", en: "QR code scanner" },
  description: {
    es: "Lee códigos QR y de barras con la cámara o desde una imagen.",
    pt: "Leia QR Codes e códigos de barras com a câmera ou de uma imagem.",
    en: "Read QR codes and barcodes with your camera or from an image.",
  },
  keywords: {
    es: ["escanear qr", "leer código qr", "lector de código de barras", "leer qr desde imagen", "escanear qr de captura"],
    pt: ["ler qr code", "escanear qr code", "leitor de código de barras", "ler qr code de imagem", "ler qr code de print"],
    en: ["scan qr code", "qr reader", "barcode scanner", "read qr code from image", "scan qr from screenshot"],
  },
  input: "image",
} satisfies ToolInfo;
