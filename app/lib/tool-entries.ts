import type { FileKind } from "./file-kinds";
import type { ToolGlyph } from "./glyphs";
import type { Lang, Localized } from "./paths";
import { normalize } from "./search";
import type { Category } from "./types";

export type ToolEntry = {
  id: string;
  category: Category;
  icon: ToolGlyph;
  takes: FileKind[];
  gives: FileKind | null;
  name: Localized<string>;
  description: Localized<string>;
  keywords: Localized<string[]>;
  path: Localized<string>;
};

let entries: Promise<ToolEntry[]> | undefined;

export function loadToolEntries() {
  entries ??= fetch("/tools.json").then((response) => {
    if (!response.ok) throw new Error("The tool list could not be loaded");
    return response.json() as Promise<ToolEntry[]>;
  });
  entries.catch(() => {
    entries = undefined;
  });
  return entries;
}

export function searchText(entry: ToolEntry, lang: Lang) {
  const words = [entry.description[lang], ...Object.values(entry.name), ...Object.values(entry.keywords).flat()];
  return normalize(words.join(" "));
}
