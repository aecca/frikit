import { baseName } from "~/lib/files";
import type { Lang } from "~/lib/paths";

const pageWord: Record<Lang, string> = { es: "Página", pt: "Página", en: "Page" };

export function joinPages(pages: string[], lang: Lang) {
  if (pages.length === 1) return pages[0];
  return pages.map((text, index) => [`— ${pageWord[lang]} ${index + 1} —`, text].filter(Boolean).join("\n\n")).join("\n\n");
}

export function hasText(pages: string[]) {
  return pages.some((text) => text.trim().length > 0);
}

export function textName(fileName: string) {
  return `${baseName(fileName)}.txt`;
}
