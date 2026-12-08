import type { FileKind } from "./file-kinds";
import type { ToolGlyph } from "./glyphs";
import type { Lang, Localized } from "./paths";
import { matchesAll, normalize, queryWords } from "./search";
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

export function findTools(entries: ToolEntry[], lang: Lang, query = "", takes?: FileKind) {
  const words = queryWords(query);
  return entries
    .filter((entry) => !takes || entry.takes.includes(takes))
    .filter((entry) => matchesAll(searchText(entry, lang), words))
    .map((entry) => ({
      id: entry.id,
      name: entry.name[lang],
      description: entry.description[lang],
      takes: entry.takes,
      gives: entry.gives,
      path: entry.path[lang],
    }));
}
