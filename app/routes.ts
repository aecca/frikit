import { index, route, type RouteConfig } from "@react-router/dev/routes";
import { creditsPath, langs, localPath } from "./lib/paths";

export default [
  index("routes/home.tsx", { id: "home-es" }),
  route("pt", "routes/home.tsx", { id: "home-pt" }),
  route("en", "routes/home.tsx", { id: "home-en" }),
  route("tools.json", "routes/tools-index.ts"),
  ...langs.map((lang) => route(localPath(lang, "manifest.webmanifest").slice(1), "routes/manifest.ts", { id: `manifest-${lang}` })),
  ...langs.map((lang) => route(creditsPath(lang).slice(1), "routes/credits.tsx", { id: `credits-${lang}` })),
  route("llms.txt", "routes/llms.ts"),
  route(":slug", "routes/tool.tsx", { id: "tool-es" }),
  route("pt/:slug", "routes/tool.tsx", { id: "tool-pt" }),
  route("en/:slug", "routes/tool.tsx", { id: "tool-en" }),
] satisfies RouteConfig;
