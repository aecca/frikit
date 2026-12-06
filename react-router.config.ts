import type { Config } from "@react-router/dev/config";
import { tools } from "./app/lib/catalog.server.ts";
import { creditsPath, homePath, langs, localPath, toolPath } from "./app/lib/paths.ts";

export default {
  ssr: false,
  prerender: [
    ...langs.flatMap((lang) => [
      homePath(lang),
      creditsPath(lang),
      ...tools.map((tool) => toolPath(lang, tool.slug[lang])),
    ]),
    ...langs.map((lang) => localPath(lang, "manifest.webmanifest")),
    "/tools.json",
    "/llms.txt",
  ],
} satisfies Config;
