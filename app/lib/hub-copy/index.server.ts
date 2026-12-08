import { isFormat } from "~/lib/formats";
import type { Keyword } from "~/lib/keywords";
import type { Lang } from "~/lib/paths";
import type { HubTopic } from "~/lib/topics";
import { en } from "./en.server";
import { es } from "./es.server";
import { pt } from "./pt.server";
import type { HubCopy, KeywordCopy } from "./types";

export const hubCopy: { [L in Lang]: HubCopy<L> } = { es, pt, en };

export function keywordCopy(lang: Lang, keyword: Keyword): KeywordCopy | undefined {
  const copy = hubCopy[lang];
  if (isFormat(keyword)) return copy.formats[keyword];
  const topics: Partial<Record<HubTopic, KeywordCopy>> = copy.topics;
  return topics[keyword];
}
