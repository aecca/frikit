import { formatNames, formats, formatTools, isFormat, type Format } from "./formats";
import { byLang, localPath, type Lang, type Localized } from "./paths";
import { toolById } from "./registry";
import { hubTopics, topics, topicTools, type HubTopic } from "./topics";
import type { Category, ToolId } from "./types";

export type Keyword = Format | HubTopic;

export const keywords: Keyword[] = [...formats, ...hubTopics];

export function isKeyword(value: string | undefined): value is Keyword {
  return keywords.some((keyword) => keyword === value);
}

export function keywordPath(lang: Lang, keyword: Keyword) {
  return localPath(lang, keyword);
}

export function keywordAlternates(keyword: Keyword): Localized<string> {
  return byLang((lang) => keywordPath(lang, keyword));
}

export function keywordFromPath(pathname: string): Keyword | undefined {
  const last = pathname.replace(/\.data$/, "").replace(/\/+$/, "").split("/").pop();
  return isKeyword(last) ? last : undefined;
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
