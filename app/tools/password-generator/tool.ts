import { KeyRound } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "password-generator",
  category: "generators",
  icon: KeyRound,
  slug: { es: "generador-de-contrasenas", pt: "gerador-de-senhas", en: "password-generator" },
} satisfies ToolInfo;
