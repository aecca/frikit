import { allMessages } from "~/i18n/all.server";
import { byLang } from "~/lib/paths";
import { toolAlternates, tools } from "~/lib/registry";
import type { ToolEntry } from "~/lib/tool-entries";
import { inputsOf } from "~/lib/types";

export function loader() {
  const entries: ToolEntry[] = tools.map((tool) => ({
    id: tool.id,
    category: tool.category,
    icon: tool.icon,
    takes: inputsOf(tool.input),
    gives: tool.output ?? null,
    name: byLang((lang) => allMessages[lang].tools[tool.id].name),
    description: byLang((lang) => allMessages[lang].tools[tool.id].description),
    keywords: byLang((lang) => allMessages[lang].tools[tool.id].keywords),
    path: toolAlternates(tool),
  }));
  return Response.json(entries);
}
