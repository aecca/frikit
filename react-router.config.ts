import type { Config } from "@react-router/dev/config";
import { tools } from "./app/lib/registry.ts";
import { formatPath, formats } from "./app/lib/formats.ts";
import { categoryPath, creditsPath, homePath, langs, localPath, toolPath } from "./app/lib/paths.ts";
import { categories } from "./app/lib/types.ts";

export default {
  ssr: false,
  prerender: [
    ...langs.flatMap((lang) => [
      homePath(lang),
      creditsPath(lang),
      ...categories.map((category) => categoryPath(lang, category)),
      ...formats.map((format) => formatPath(lang, format)),
      ...tools.map((tool) => toolPath(lang, tool.slug[lang])),
    ]),
    ...langs.map((lang) => localPath(lang, "manifest.webmanifest")),
    "/tools.json",
    "/llms.txt",
    "/.well-known/agent-skills/index.json",
    "/.well-known/agent-skills/frikit/SKILL.md",
  ],
} satisfies Config;
