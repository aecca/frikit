import { data } from "react-router";
import { HubPage } from "~/components/hub-page";
import { allMessages } from "~/i18n/all.server";
import { keywordCopy } from "~/lib/hub-copy/index.server";
import { keywordAlternates, keywordArt, keywordFromPath, keywordName, keywordPath, keywordTools } from "~/lib/keywords";
import { homePath, langFromRequest } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { categoryJsonLd, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/keyword";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const keyword = keywordFromPath(new URL(request.url).pathname);
  if (!keyword) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const copy = keywordCopy(lang, keyword);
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
        path: keywordPath(lang, keyword),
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
