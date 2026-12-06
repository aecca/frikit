import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { toolHref } from "~/lib/registry";
import type { ToolInfo } from "~/lib/types";

export function ToolTiles({ tools }: { tools: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  return (
    <ul className="grid gap-3 @xl/main:grid-cols-2 @4xl/main:grid-cols-4">
      {tools.map((tool) => {
        const texts = messages.tools[tool.id];
        return (
          <li key={tool.id}>
            <Link
              to={toolHref(tool, lang)}
              prefetch="intent"
              className="flex h-full gap-3 rounded-2xl border bg-card p-4 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_8px_24px_-14px_oklch(0_0_0/30%)] @4xl/main:flex-col"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <ToolIcon node={tool.icon} className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block leading-snug font-semibold">{texts.name}</span>
                <span className="mt-1 line-clamp-2 block text-[13.5px] leading-snug text-pretty text-muted-foreground">
                  {texts.description}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ToolRows({ tools }: { tools: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  return (
    <ul className="grid gap-x-8 @xl/main:grid-cols-2 @4xl/main:grid-cols-3">
      {tools.map((tool) => {
        const texts = messages.tools[tool.id];
        return (
          <li key={tool.id} className="border-b">
            <Link
              to={toolHref(tool, lang)}
              prefetch="intent"
              className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-foreground/[0.04]"
            >
              <ToolIcon node={tool.icon} className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-[14.5px] leading-snug font-medium">{texts.name}</span>
                <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-pretty text-muted-foreground">
                  {texts.description}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
