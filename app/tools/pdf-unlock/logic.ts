import { baseName } from "~/lib/files";
import type { Lang } from "~/lib/paths";

const suffixes: Record<Lang, string> = { es: "-desbloqueado", pt: "-desbloqueado", en: "-unlocked" };

export function unlockedName(fileName: string, lang: Lang) {
  return `${baseName(fileName)}${suffixes[lang]}.pdf`;
}
