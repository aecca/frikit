import { KeyRound } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "password-generator",
  category: "generators",
  icon: KeyRound,
  slug: { es: "generador-de-contrasenas", pt: "gerador-de-senhas", en: "password-generator" },
  name: { es: "Generador de contraseñas", pt: "Gerador de senhas", en: "Password generator" },
  description: {
    es: "Crea contraseñas seguras y aleatorias del largo que quieras.",
    pt: "Crie senhas seguras e aleatórias do tamanho que quiser.",
    en: "Make strong, random passwords of any length.",
  },
  keywords: {
    es: ["crear contraseña segura", "contraseña aleatoria", "generar clave", "clave segura", "contraseña fuerte"],
    pt: ["criar senha segura", "senha aleatória", "gerar senha forte", "senha forte"],
    en: ["strong password", "random password", "generate password", "secure password"],
  },
} satisfies ToolInfo;
