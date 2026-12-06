import { baseName } from "~/lib/files";
import type { Lang } from "~/lib/paths";

const suffixes: Record<Lang, string> = { es: "-protegido", pt: "-protegido", en: "-protected" };

export function protectedName(fileName: string, lang: Lang) {
  return `${baseName(fileName)}${suffixes[lang]}.pdf`;
}

export type PasswordCheck = "empty" | "mismatch" | "pending" | "ok";

export function checkPasswords(password: string, confirmation: string): PasswordCheck {
  if (password.length === 0) return "empty";
  if (confirmation.length === 0) return "pending";
  return password.normalize("NFC") === confirmation.normalize("NFC") ? "ok" : "mismatch";
}
