import { data } from "react-router";
import { HubPage } from "~/components/hub-page";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { faqsForCategory } from "~/lib/faq";
import { categoryPopular } from "~/lib/formats";
import { hubCopy } from "~/lib/hub-copy/index.server";
import { categoryAlternates, categoryFromPath, categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { groups, toolHref } from "~/lib/registry";
import { categoryJsonLd, metaDescription, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/category";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const category = categoryFromPath(lang, new URL(request.url).pathname);
  if (!category) throw data(null, { status: 404 });
  const group = groups.find((item) => item.category === category);
  if (!group) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const t = messages.app;
  const copy = hubCopy[lang].categories[category];
  const name = t.categories[category];
  const title = `${copy.title} · frikit`;
  const description = metaDescription(lang, t.categoryDescriptions[category]);
  return {
    category,
    h1: copy.h1,
    meta: pageMeta({
      lang,
      title,
      description,
      alternates: categoryAlternates(category),
      imagePath: `/og/${lang}-${category}.png`,
      imageAlt: title,
      jsonLd: categoryJsonLd({
        lang,
        name,
        description,
        path: categoryPath(lang, category),
        homeName: t.nav.home,
        homeUrlPath: homePath(lang),
        tools: group.tools.map((tool) => ({
          name: messages.tools[tool.id].name,
          description: messages.tools[tool.id].description,
          path: toolHref(tool, lang),
        })),
        faqs: faqsForCategory(lang, category),
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function CategoryPage({ loaderData }: Route.ComponentProps) {
  const lang = useLang();
  const t = useMessages().app;
  const { category, h1 } = loaderData;
  const group = groups.find((item) => item.category === category);
  if (!group) return null;
  return (
    <HubPage
      art={category}
      crumb={t.categories[category]}
      h1={h1}
      lead={t.categoryDescriptions[category]}
      tools={group.tools}
      popular={categoryPopular[category]}
      faqs={faqsForCategory(lang, category)}
      current={{ category }}
    />
  );
}
