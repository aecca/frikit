import { LockOpen } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-unlock",
  category: "pdf",
  icon: LockOpen,
  slug: { es: "desbloquear-pdf", pt: "desbloquear-pdf", en: "unlock-pdf" },
  name: { es: "Desbloquear PDF", pt: "Desbloquear PDF", en: "Unlock PDF" },
  description: {
    es: "Quita la contraseña o las restricciones de tus PDF.",
    pt: "Remova a senha ou as restrições dos seus PDFs.",
    en: "Remove the password or the restrictions from your PDFs.",
  },
  keywords: {
    es: ["quitar contraseña a pdf", "quitar clave de pdf", "desproteger pdf", "quitar restricciones de pdf", "permitir copiar e imprimir"],
    pt: ["remover senha de pdf", "tirar senha de pdf", "desproteger pdf", "remover restrições de pdf"],
    en: ["remove pdf password", "decrypt pdf", "remove pdf restrictions", "unprotect pdf"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
