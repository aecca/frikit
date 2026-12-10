import { toolAliases, type Aliases } from "./aliases";
import { countries } from "./country";
import { countryAliases, countrySlugs } from "./country-pages";
import { landings } from "./landings";
import { pagePaths, resourcePaths } from "./pages";
import { categorySlugs, langs, localPath, sitePages, sitePageSlugs, type Lang, type Localized } from "./paths";
import { toolById, toolHref, tools } from "./registry";
import { shortcutTopics, topicTools } from "./topics";

export type Redirect = { from: string; to: string };

export type AliasSource = Redirect & { page: string };

type NamedPage = { key: string; slugs: Localized<string>; aliases: Aliases };

export const staticLimit = 2000;

export const dynamicLimit = 100;

const namedPages: NamedPage[] = [
  ...tools.map((tool) => ({ key: tool.id, slugs: tool.slug, aliases: toolAliases[tool.id] ?? {} })),
  ...landings.map((landing) => ({ key: landing.id, slugs: landing.slug, aliases: landing.aliases })),
  ...Object.entries(categorySlugs).map(([key, slugs]) => ({ key, slugs, aliases: {} })),
  ...sitePages.map((page) => ({ key: page, slugs: sitePageSlugs[page], aliases: {} })),
  ...countries.map((country) => ({ key: `country-${country}`, slugs: countrySlugs[country], aliases: countryAliases(country) })),
];

function namesIn(page: NamedPage, lang: Lang) {
  return [page.slugs[lang], ...(page.aliases[lang] ?? [])];
}

function source(page: NamedPage, lang: Lang, from: string): AliasSource {
  return { from, to: localPath(lang, page.slugs[lang]), page: page.key };
}

function rootSources(): AliasSource[] {
  return langs.flatMap((lang) =>
    namedPages.flatMap((page) => namesIn(page, lang).map((name) => source(page, lang, localPath("es", name)))),
  );
}

function prefixSources(lang: Lang): AliasSource[] {
  return namedPages.flatMap((page) =>
    langs.filter((other) => other !== lang).map((other) => source(page, lang, localPath(lang, page.slugs[other]))),
  );
}

function prefixVariantSources(lang: Lang): AliasSource[] {
  return namedPages.flatMap((page) => (page.aliases[lang] ?? []).map((name) => source(page, lang, localPath(lang, name))));
}

function topicSources(): AliasSource[] {
  return shortcutTopics.flatMap((topic) => {
    const tool = toolById(topicTools(topic)[0]);
    return langs.map((lang) => ({ from: localPath(lang, topic), to: toolHref(tool, lang), page: tool.id }));
  });
}

const prefixes = langs.filter((lang) => lang !== "es");

function ruleSources(): AliasSource[] {
  return [...rootSources(), ...prefixes.flatMap(prefixSources), ...topicSources(), { from: "/es", to: "/", page: "home" }];
}

export function aliasSources(): AliasSource[] {
  return [...ruleSources(), ...prefixes.flatMap(prefixVariantSources)];
}

export const pages = new Set(langs.flatMap(pagePaths));

const reserved = new Set([...pages, ...resourcePaths]);

function firstOfEach(sources: AliasSource[]): Redirect[] {
  const seen = new Set<string>();
  const list: Redirect[] = [];
  for (const { from, to } of sources) {
    if (reserved.has(from) || seen.has(from)) continue;
    seen.add(from);
    list.push({ from, to });
  }
  return list;
}

export const redirects = firstOfEach(ruleSources());

export const dynamicRedirects: Redirect[] = [{ from: "/es/*", to: "/:splat" }];

export function redirectsFile() {
  return [...redirects, ...dynamicRedirects].map(({ from, to }) => `${from} ${to} 301\n`).join("");
}

const targets = new Map(firstOfEach(aliasSources()).map(({ from, to }) => [from, to]));

function decode(path: string) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function normalize(pathname: string) {
  const path = decode(pathname)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");
  if (path === "/es" || path === "") return "/";
  return path.startsWith("/es/") ? path.slice(3) : path;
}

export function aliasTarget(pathname: string): string | undefined {
  const path = normalize(pathname);
  const target = targets.get(path) ?? (pages.has(path) ? path : undefined);
  return target === pathname ? undefined : target;
}
