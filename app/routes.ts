import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";
import { countries } from "./lib/country";
import { countrySlugs } from "./lib/country-pages";
import { keywordPages } from "./lib/keywords";
import { categorySlug, homePath, langs, localPath, sitePagePath, sitePages, type Lang } from "./lib/paths";
import { categories } from "./lib/types";

function pages(lang: Lang) {
  return [
    index("routes/home.tsx", { id: `home-${lang}` }),
    ...sitePages.map((page) =>
      route(sitePagePath(page, lang).slice(homePath(lang).length).replace(/^\//, ""), `routes/${page}.tsx`, { id: `${page}-${lang}` }),
    ),
    ...categories.map((category) =>
      route(categorySlug(category, lang), "routes/category.tsx", { id: `category-${lang}-${category}` }),
    ),
    ...keywordPages(lang).map((page) => route(page.slug, "routes/keyword.tsx", { id: `keyword-${lang}-${page.keyword}` })),
    ...countries.map((country) => route(countrySlugs[country][lang], "routes/country.tsx", { id: `country-${lang}-${country}` })),
    route(":slug", "routes/tool.tsx", { id: `tool-${lang}` }),
    route("*", "routes/not-found.tsx", { id: `not-found-${lang}` }),
  ];
}

export default [
  layout("routes/es.tsx", pages("es")),
  route("pt", "routes/pt.tsx", pages("pt")),
  route("en", "routes/en.tsx", pages("en")),
  route("tools.json", "routes/tools-index.ts"),
  ...langs.map((lang) => route(localPath(lang, "manifest.webmanifest").slice(1), "routes/manifest.ts", { id: `manifest-${lang}` })),
  route("llms.txt", "routes/llms.ts"),
  route("_redirects", "routes/redirects.ts"),
  route(".well-known/agent-skills/index.json", "routes/agent-skills.ts"),
  route(".well-known/agent-skills/frikit/SKILL.md", "routes/agent-skill.ts"),
] satisfies RouteConfig;
