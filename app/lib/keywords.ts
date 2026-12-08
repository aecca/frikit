import { formatNames, formats, formatTools, isFormat, type Format } from "./formats";
import { byLang, langs, localPath, type Lang, type Localized } from "./paths";
import { toolById, toolHref } from "./registry";
import { hubTopics, topics, topicSlug, topicTools, type HubTopic } from "./topics";
import type { Category, ToolId } from "./types";

export type Keyword = Format | HubTopic;

export type KeywordPage = { keyword: Keyword; slug: string; path: string };

export const keywords: Keyword[] = [...formats, ...hubTopics];

export function keywordSlug(lang: Lang, keyword: Keyword): string | undefined {
  return isFormat(keyword) ? keyword : topicSlug(keyword, lang);
}

export function keywordPath(lang: Lang, keyword: Keyword): string | undefined {
  const slug = keywordSlug(lang, keyword);
  return slug === undefined ? undefined : localPath(lang, slug);
}

export function keywordPages(lang: Lang): KeywordPage[] {
  return keywords.flatMap((keyword) => {
    const slug = keywordSlug(lang, keyword);
    return slug === undefined ? [] : [{ keyword, slug, path: localPath(lang, slug) }];
  });
}

export function keywordAlternates(keyword: Keyword): Partial<Localized<string>> {
  return Object.fromEntries(
    langs.flatMap((lang) => {
      const path = keywordPath(lang, keyword);
      return path === undefined ? [] : [[lang, path]];
    }),
  );
}

export function keywordLinks(keyword: Keyword): Localized<string> {
  const fallback = toolById(keywordTools(keyword)[0]);
  return byLang((lang) => keywordPath(lang, keyword) ?? toolHref(fallback, lang));
}

export function findKeywordPage(lang: Lang, pathname: string): KeywordPage | undefined {
  const last = pathname.replace(/\.data$/, "").replace(/\/+$/, "").split("/").pop();
  return keywordPages(lang).find((page) => page.slug === last);
}

export function keywordTools(keyword: Keyword): readonly ToolId[] {
  return isFormat(keyword) ? formatTools[keyword] : topicTools(keyword);
}

export function keywordName(keyword: Keyword, lang: Lang): string {
  if (isFormat(keyword)) return formatNames[keyword];
  const name = topics[keyword].name;
  return typeof name === "string" ? name : name[lang];
}

export function keywordArt(keyword: Keyword): Format | Category {
  return isFormat(keyword) ? keyword : toolById(topicTools(keyword)[0]).category;
}
