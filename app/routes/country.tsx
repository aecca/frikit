import { data } from "react-router";
import { CountryPage } from "~/components/country-page";
import { allMessages } from "~/i18n/all.server";
import { countryAlternates, countryAt, countryHeadings, countryNames, countryPath } from "~/lib/country-pages";
import { countryCopy, countryFragment, countrySources, countryTools } from "~/lib/country-pages.server";
import { homePath, langFromRequest } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { categoryJsonLd, pageMeta } from "~/lib/seo.server";
import type { Route } from "./+types/country";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const country = countryAt(lang, new URL(request.url).pathname);
  if (!country) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const copy = countryCopy[country][lang];
  const ids = countryTools(country);
  const h1 = countryHeadings[country][lang];
  const title = `${copy.title} · frikit`;
  return {
    country,
    name: countryNames[country][lang],
    h1,
    lead: copy.lead,
    tools: ids.map((id) => ({ id, fragment: countryFragment(id, country) })),
    sources: countrySources(country, lang),
    meta: pageMeta({
      lang,
      title,
      description: copy.lead,
      alternates: countryAlternates(country),
      imagePath: `/og/${lang}-calculators.png`,
      imageAlt: title,
      jsonLd: categoryJsonLd({
        lang,
        name: h1,
        description: copy.lead,
        path: countryPath(lang, country),
        homeName: messages.app.nav.home,
        homeUrlPath: homePath(lang),
        tools: ids.map(toolById).map((tool) => ({
          name: messages.tools[tool.id].name,
          description: messages.tools[tool.id].description,
          path: toolHref(tool, lang),
        })),
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function Country({ loaderData }: Route.ComponentProps) {
  const { country, name, h1, lead, tools, sources } = loaderData;
  return <CountryPage country={country} name={name} h1={h1} lead={lead} tools={tools} sources={sources} />;
}
