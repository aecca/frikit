import { cn } from "cn";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { placeTools } from "~/lib/country";
import { useEntrance } from "~/lib/entrance";
import { growIntoTool } from "~/lib/grow";
import { toolHref } from "~/lib/registry";
import { preloadToolUi } from "~/lib/tool-ui";
import type { ToolId, ToolInfo } from "~/lib/types";

export function ToolList({
  tools,
  limit,
  className,
  grow = false,
  onOpen,
  everywhere = false,
  fragments,
}: {
  tools: ToolInfo[];
  limit?: number;
  className?: string;
  grow?: boolean;
  onOpen?: () => void;
  everywhere?: boolean;
  fragments?: Partial<Record<ToolId, string>>;
}) {
  const lang = useLang();
  const messages = useMessages();
  const enters = useEntrance();
  const placed = everywhere ? tools.slice(0, limit).map((tool) => ({ tool, in: undefined })) : placeTools(tools, limit);
  return (
    <ul className={cn("grid gap-x-10 @3xl/main:grid-cols-2", className)}>
      {placed.map(({ tool, in: shownIn }, index) => {
        const texts = messages.tools[tool.id];
        return (
          <li
            key={tool.id}
            data-in={shownIn}
            className={enters ? "enter" : undefined}
            style={enters ? ({ "--i": index } as CSSProperties) : undefined}
          >
            <Link
              viewTransition
              to={`${toolHref(tool, lang)}${fragments?.[tool.id] ?? ""}`}
              prefetch="intent"
              onClick={(event) => {
                if (grow) growIntoTool(event);
                onOpen?.();
              }}
              onPointerEnter={() => preloadToolUi(tool.id)}
              onFocus={() => preloadToolUi(tool.id)}
              className="group -mx-3 grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3.5 rounded-lg px-3 py-3 outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] focus-visible:ring-3 focus-visible:ring-ring/20"
            >
              <ToolIcon tool={tool} className="mt-px size-5 text-(--tone)" />
              <span className="text-[15px] leading-snug">{texts.name}</span>
              <span className="col-start-2 mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-pretty text-muted-foreground">{texts.description}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
