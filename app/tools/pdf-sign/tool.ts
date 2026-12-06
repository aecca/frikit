import { Signature } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-sign",
  category: "pdf",
  icon: Signature,
  slug: { es: "firmar-pdf", pt: "assinar-pdf", en: "sign-pdf" },
  name: { es: "Firmar PDF", pt: "Assinar PDF", en: "Sign PDF" },
  description: {
    es: "Dibuja tu firma o usa una foto de ella y colócala en el PDF.",
    pt: "Desenhe sua assinatura ou use uma foto dela e coloque no PDF.",
    en: "Draw your signature or use a photo of it, and place it on the PDF.",
  },
  keywords: {
    es: ["poner firma en pdf", "agregar firma a pdf", "firmar documento", "firma en pdf"],
    pt: ["colocar assinatura em pdf", "assinatura em pdf", "assinar documento"],
    en: ["add signature to pdf", "sign document", "signature on pdf"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
