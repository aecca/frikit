import { FileLock } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-protect",
  category: "pdf",
  icon: FileLock,
  slug: { es: "proteger-pdf", pt: "proteger-pdf", en: "protect-pdf" },
  name: { es: "Proteger PDF", pt: "Proteger PDF", en: "Protect PDF" },
  description: {
    es: "Ponle una contraseña a tu PDF para que nadie más pueda abrirlo.",
    pt: "Coloque uma senha no seu PDF para que ninguém mais possa abri-lo.",
    en: "Add a password to your PDF so only people who know it can open it.",
  },
  keywords: {
    es: ["poner contraseña a pdf", "poner clave a pdf", "encriptar pdf", "cifrar pdf", "bloquear pdf"],
    pt: ["colocar senha em pdf", "senha no pdf", "criptografar pdf", "bloquear pdf"],
    en: ["password protect pdf", "add password to pdf", "encrypt pdf", "lock pdf"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
