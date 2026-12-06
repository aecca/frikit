import { baseName } from "~/lib/files";

export function joinPages(pages: string[], pageWord: string) {
  if (pages.length === 1) return pages[0];
  return pages.map((text, index) => [`— ${pageWord} ${index + 1} —`, text].filter(Boolean).join("\n\n")).join("\n\n");
}

export function hasText(pages: string[]) {
  return pages.some((text) => text.trim().length > 0);
}

export function textName(fileName: string) {
  return `${baseName(fileName)}.txt`;
}
