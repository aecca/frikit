import { tools } from "~/lib/catalog.server";
import { byLang, toolPath } from "~/lib/paths";
import type { ToolEntry } from "~/lib/tool-entries";
import { inputsOf } from "~/lib/types";

export function loader() {
  const entries: ToolEntry[] = tools.map((tool) => ({
    id: tool.id,
    category: tool.category,
    icon: tool.icon,
    takes: inputsOf(tool.input),
    gives: tool.output ?? null,
    name: tool.name,
    description: tool.description,
    keywords: tool.keywords,
    path: byLang((lang) => toolPath(lang, tool.slug[lang])),
  }));
  return Response.json(entries);
}
