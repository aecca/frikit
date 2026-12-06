import { baseName } from "~/lib/files";

export type Page = { number: number; text: string };

export function numberPages(texts: string[]): Page[] {
  return texts.map((text, index) => ({ number: index + 1, text }));
}

export function joinPages(pages: Page[], pageWord: string) {
  if (pages.length === 1) return pages[0].text;
  return pages.map((page) => [`— ${pageWord} ${page.number} —`, page.text].filter(Boolean).join("\n\n")).join("\n\n");
}

export function hasText(pages: Page[]) {
  return pages.some((page) => page.text.trim().length > 0);
}

export function countWords(pages: Page[]) {
  return pages.reduce((sum, page) => sum + (page.text.match(/\S+/g)?.length ?? 0), 0);
}

export function textName(fileName: string) {
  return `${baseName(fileName)}.txt`;
}
