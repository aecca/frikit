import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { toolHref } from "~/lib/registry";
import type { ToolInfo } from "~/lib/types";

export function ToolList({ tools, onOpen }: { tools: ToolInfo[]; onOpen?: () => void }) {
  const lang = useLang();
  const messages = useMessages();
  return (
    <ul className="grid gap-2.5 @xl/main:grid-cols-2 @4xl/main:grid-cols-3">
      {tools.map((tool) => {
        const texts = messages.tools[tool.id];
        return (
          <li key={tool.id}>
            <Link
              to={toolHref(tool, lang)}
              prefetch="intent"
              onClick={onOpen}
              className="flex h-full gap-3 rounded-[14px] border bg-card p-3.5 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_6px_18px_-10px_oklch(0_0_0/25%)]"
            >
              <ToolIcon node={tool.icon} className="mt-px size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block leading-snug font-semibold">{texts.name}</span>
                <span className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{texts.description}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
