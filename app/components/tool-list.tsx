import { cn } from "cn";
import type { KeyboardEvent } from "react";
import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import type { ToolCard } from "~/lib/types";

export function ToolList({
  tools,
  highlight,
  onOpen,
  onKeyDown,
}: {
  tools: ToolCard[];
  highlight?: string;
  onOpen?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li key={tool.id}>
          <Link
            to={tool.href}
            prefetch="intent"
            data-tool={tool.id}
            onClick={onOpen}
            onKeyDown={onKeyDown}
            className={cn(
              "-mx-3 flex gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-accent focus-visible:bg-accent",
              highlight === tool.id && "bg-accent",
            )}
          >
            <ToolIcon node={tool.icon} className="mt-px size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block leading-snug font-medium">{tool.name}</span>
              <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{tool.description}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
