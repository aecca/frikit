import { isFormat } from "~/lib/formats";
import type { Keyword } from "~/lib/keywords";
import type { Lang } from "~/lib/paths";
import { en } from "./en.server";
import { es } from "./es.server";
import { pt } from "./pt.server";
import type { HubCopy, KeywordCopy } from "./types";

export const hubCopy: Record<Lang, HubCopy> = { es, pt, en };

export function keywordCopy(lang: Lang, keyword: Keyword): KeywordCopy {
  const copy = hubCopy[lang];
  return isFormat(keyword) ? copy.formats[keyword] : copy.topics[keyword];
}
