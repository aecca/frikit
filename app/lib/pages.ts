import { countryPagePaths } from "./country-pages";
import { keywordPages } from "./keywords";
import { landingHref, landings } from "./landings";
import { categoryPath, homePath, langs, localPath, sitePagePath, sitePages, type Lang } from "./paths";
import { toolHref, tools } from "./registry";
import { categories } from "./types";

export function pagePaths(lang: Lang): string[] {
  return [
    homePath(lang),
    ...sitePages.map((page) => sitePagePath(page, lang)),
    ...categories.map((category) => categoryPath(lang, category)),
    ...keywordPages(lang).map((page) => page.path),
    ...countryPagePaths(lang),
    ...tools.map((tool) => toolHref(tool, lang)),
    ...landings.map((landing) => landingHref(landing, lang)),
  ];
}

export const resourcePaths = [
  ...langs.map((lang) => localPath(lang, "manifest.webmanifest")),
  "/tools.json",
  "/llms.txt",
  "/_redirects",
  "/.well-known/agent-skills/index.json",
  "/.well-known/agent-skills/frikit/SKILL.md",
];
