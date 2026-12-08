import { findTools, type ToolEntry } from "~/lib/tool-entries";
import type { Lang } from "~/lib/paths";
import { siteUrl } from "~/lib/seo.server";
import { loader } from "~/routes/tools-index";

let entries: Promise<ToolEntry[]> | undefined;

export function catalog() {
  entries ??= loader().json() as Promise<ToolEntry[]>;
  return entries;
}

export function webUrl(path: string) {
  return `${siteUrl}${path}`;
}

export function pageOf(entry: ToolEntry, lang: Lang) {
  return webUrl(entry.path[lang]);
}

export { findTools };
