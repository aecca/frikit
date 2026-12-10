import type { Messages } from "~/i18n/es";
import type { Country } from "./country";
import { countryNames, countryPath } from "./country-pages";
import { formatNames, formatPath, formats, formatTools } from "./formats";
import { keywordName, keywordPath } from "./keywords";
import { landingHref, landings, type LandingId } from "./landings";
import { categoryPath, type Lang } from "./paths";
import { toolHref } from "./registry";
import { hubTopics, topicTools } from "./topics";
import type { ToolInfo } from "./types";

export type ToolTag = { key: string; name: string; to: string; flag?: Country; variant?: true };

function topicTags(tool: ToolInfo, lang: Lang, messages: Messages): ToolTag[] {
  return [
    { key: tool.category, name: messages.app.categories[tool.category], to: categoryPath(lang, tool.category) },
    ...formats
      .filter((format) => formatTools[format].includes(tool.id))
      .map((format) => ({ key: format, name: formatNames[format], to: formatPath(lang, format) })),
    ...hubTopics.flatMap((topic) => {
      const to = keywordPath(lang, topic);
      return to !== undefined && topicTools(topic).includes(tool.id) ? [{ key: topic, name: keywordName(topic, lang), to }] : [];
    }),
  ];
}

function variantTags(tool: ToolInfo, lang: Lang, messages: Messages, landing: LandingId | undefined): ToolTag[] {
  const own = landings.filter((item) => item.tool === tool.id);
  if (own.length === 0) return [];
  const base: ToolTag = { key: tool.id, name: messages.tools[tool.id].name, to: toolHref(tool, lang), variant: true };
  return [
    ...(landing === undefined ? [] : [base]),
    ...own
      .filter((item) => item.id !== landing)
      .map((item): ToolTag => ({ key: item.id, name: messages.landings[item.id].name, to: landingHref(item, lang), variant: true })),
  ];
}

function countryTags(shown: readonly Country[], lang: Lang): ToolTag[] {
  return shown.map((country) => ({ key: country, name: countryNames[country][lang], to: countryPath(lang, country), flag: country }));
}

export function toolTags({
  tool,
  lang,
  messages,
  countries,
  landing,
}: {
  tool: ToolInfo;
  lang: Lang;
  messages: Messages;
  countries: readonly Country[];
  landing?: LandingId;
}): ToolTag[] {
  return [...topicTags(tool, lang, messages), ...variantTags(tool, lang, messages, landing), ...countryTags(countries, lang)];
}

export function tagKeywords(keywords: readonly string[], tags: readonly ToolTag[]): string[] {
  const seen = new Set<string>();
  return [...keywords, ...tags.filter((tag) => !tag.variant).map((tag) => tag.name)].filter((word) => {
    const key = word.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
