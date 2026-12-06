import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";
import { creditsPath, homePath, langs, localPath, type Lang } from "./lib/paths";

function pages(lang: Lang) {
  return [
    index("routes/home.tsx", { id: `home-${lang}` }),
    route(creditsPath(lang).slice(homePath(lang).length).replace(/^\//, ""), "routes/credits.tsx", { id: `credits-${lang}` }),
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
] satisfies RouteConfig;
