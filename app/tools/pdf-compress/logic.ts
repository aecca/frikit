import { baseName } from "~/lib/files";
import type { Lang } from "~/lib/paths";

const suffixes: Record<Lang, string> = { es: "-comprimido", pt: "-comprimido", en: "-compressed" };

export function compressedName(fileName: string, lang: Lang) {
  return `${baseName(fileName)}${suffixes[lang]}.pdf`;
}

export function savedPercent(before: number, after: number) {
  return before > 0 ? Math.max(0, Math.floor((1 - after / before) * 100)) : 0;
}

export function totals(sizes: { before: number; after: number | null }[]) {
  return sizes.reduce<{ before: number; after: number }>(
    (sum, size) => ({ before: sum.before + size.before, after: sum.after + (size.after ?? size.before) }),
    { before: 0, after: 0 },
  );
}
