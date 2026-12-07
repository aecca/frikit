import type { Config } from "@react-router/dev/config";
import { pagePaths, resourcePaths } from "./app/lib/pages.ts";
import { langs } from "./app/lib/paths.ts";

export default {
  ssr: false,
  prerender: [...langs.flatMap(pagePaths), ...resourcePaths],
} satisfies Config;
