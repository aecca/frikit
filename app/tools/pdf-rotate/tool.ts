import { RotateCw } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-rotate",
  category: "pdf",
  icon: RotateCw,
  slug: { es: "rotar-pdf", pt: "girar-pdf", en: "rotate-pdf" },
  name: { es: "Rotar PDF", pt: "Girar PDF", en: "Rotate PDF" },
  description: {
    es: "Gira las páginas de tu PDF, una por una o todas a la vez.",
    pt: "Gire as páginas do seu PDF, uma por uma ou todas de uma vez.",
    en: "Rotate the pages of your PDF, one by one or all at once.",
  },
  keywords: {
    es: ["girar pdf", "voltear pdf", "rodar pdf", "rotar páginas de un pdf", "enderezar pdf"],
    pt: ["rotacionar pdf", "girar páginas pdf", "virar pdf", "rodar pdf"],
    en: ["rotate pdf pages", "turn pdf pages", "flip pdf", "fix pdf orientation"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
