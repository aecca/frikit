import { data } from "react-router";
import { HubPage } from "~/components/hub-page";
import { allMessages } from "~/i18n/all.server";
import { keywordCopy } from "~/lib/hub-copy/index.server";
import { findKeywordPage, keywordAlternates, keywordArt, keywordName, keywordTools } from "~/lib/keywords";
import { homePath, langFromRequest } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { categoryJsonLd, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/keyword";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const page = findKeywordPage(lang, new URL(request.url).pathname);
  const copy = page && keywordCopy(lang, page.keyword);
  if (!page || !copy) throw data(null, { status: 404 });
  const { keyword } = page;
  const messages = allMessages[lang];
  const name = keywordName(keyword, lang);
  const title = `${copy.title} · frikit`;
  return {
    keyword,
    name,
    h1: copy.h1,
    lead: copy.lead,
    faqs: copy.faqs,
    meta: pageMeta({
      lang,
      title,
      description: copy.description,
      alternates: keywordAlternates(keyword),
      imagePath: `/og/${lang}-${keyword}.png`,
      imageAlt: title,
      jsonLd: categoryJsonLd({
        lang,
        name,
        description: copy.description,
        path: page.path,
        homeName: messages.app.nav.home,
        homeUrlPath: homePath(lang),
        tools: keywordTools(keyword).map(toolById).map((tool) => ({
          name: messages.tools[tool.id].name,
          description: messages.tools[tool.id].description,
          path: toolHref(tool, lang),
        })),
        faqs: copy.faqs,
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function KeywordPage({ loaderData }: Route.ComponentProps) {
  const { keyword, name, h1, lead, faqs } = loaderData;
  const ids = keywordTools(keyword);
  return (
    <HubPage
      art={keywordArt(keyword)}
      crumb={name}
      h1={h1}
      lead={lead}
      tools={ids.map(toolById)}
      popular={ids}
      faqs={faqs}
      current={{ keyword }}
    />
  );
}
