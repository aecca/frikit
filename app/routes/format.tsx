import { data } from "react-router";
import { HubPage } from "~/components/hub-page";
import { allMessages } from "~/i18n/all.server";
import { formatAlternates, formatFromPath, formatNames, formatPath, formatTools } from "~/lib/formats";
import { hubCopy } from "~/lib/hub-copy/index.server";
import { homePath, langFromRequest } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { categoryJsonLd, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/format";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const format = formatFromPath(new URL(request.url).pathname);
  if (!format) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const copy = hubCopy[lang].formats[format];
  const title = `${copy.title} · frikit`;
  return {
    format,
    h1: copy.h1,
    lead: copy.lead,
    faqs: copy.faqs,
    meta: pageMeta({
      lang,
      title,
      description: copy.description,
      alternates: formatAlternates(format),
      imagePath: `/og/${lang}-${format}.png`,
      imageAlt: title,
      jsonLd: categoryJsonLd({
        lang,
        name: formatNames[format],
        description: copy.description,
        path: formatPath(lang, format),
        homeName: messages.app.nav.home,
        homeUrlPath: homePath(lang),
        tools: formatTools[format].map(toolById).map((tool) => ({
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

export default function FormatPage({ loaderData }: Route.ComponentProps) {
  const { format, h1, lead, faqs } = loaderData;
  const ids = formatTools[format];
  return (
    <HubPage
      art={format}
      crumb={formatNames[format]}
      h1={h1}
      lead={lead}
      tools={ids.map(toolById)}
      popular={ids}
      faqs={faqs}
      current={{ format }}
    />
  );
}
