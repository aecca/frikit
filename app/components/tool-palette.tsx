import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandList,
} from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { groups, toolHref, toolById } from "~/lib/registry";
import { matchesAll, normalize, queryWords } from "~/lib/search";
import { useShelf } from "~/lib/shelf";
import type { ToolId, ToolInfo } from "~/lib/types";

const indexes = new WeakMap<Messages, Map<ToolId, string>>();

function searchIndex(messages: Messages) {
  let index = indexes.get(messages);
  if (!index) {
    index = new Map(
      groups.flatMap((group) =>
        group.tools.map((tool) => {
          const texts = messages.tools[tool.id];
          return [tool.id, normalize([texts.name, texts.description, ...texts.keywords].join(" "))] as const;
        }),
      ),
    );
    indexes.set(messages, index);
  }
  return index;
}

export default function ToolPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const navigate = useNavigate();
  const { starred, recent } = useShelf();
  const [query, setQuery] = useState("");

  const words = queryWords(query);
  const index = searchIndex(messages);
  const matches = groups
    .map((group) => ({ ...group, tools: group.tools.filter((tool) => matchesAll(index.get(tool.id) ?? "", words)) }))
    .filter((group) => group.tools.length > 0);
  const favoriteTools = words.length === 0 ? starred.map(toolById) : [];
  const starredSet = new Set(starred);
  const recentTools =
    words.length === 0
      ? recent
          .filter((visit) => !starredSet.has(visit.id))
          .slice(0, 4)
          .map((visit) => toolById(visit.id))
      : [];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) setQuery("");
      }}
      pendingAnnouncement={t.working}
    >
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/50" />
      <DialogContent className="fixed top-[min(12vh,7rem)] left-1/2 z-50 flex max-h-[min(34rem,calc(100dvh-2rem))] w-[min(40rem,calc(100%-1.5rem))] -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg transition-[opacity,translate] duration-150 ease-out outline-none data-ending-style:opacity-0 data-starting-style:translate-y-1.5 data-starting-style:opacity-0 data-[keyboard]:top-3">
        <DialogTitle className="sr-only">{t.search}</DialogTitle>
        <Command
          filter={false}
          query={query}
          onQueryChange={setQuery}
          pendingAnnouncement={t.working}
          onAction={(value) => {
            onOpenChange(false);
            const id = value.replace(/^(?:fav|recent):/, "") as ToolId;
            navigate(toolHref(toolById(id), lang));
          }}
          className="flex min-h-0 flex-col"
        >
          <div className="flex items-center gap-3 border-b px-4">
            <SearchIcon aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
            <CommandInput
              aria-label={t.search}
              placeholder={t.search}
              className="h-13 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </div>
          <CommandEmpty className="text-center text-sm text-pretty text-muted-foreground data-empty:px-4 data-empty:py-10">
            {t.noResults}
          </CommandEmpty>
          <CommandList className="min-h-0 overflow-y-auto overscroll-contain p-2 empty:hidden">
            {favoriteTools.length > 0 && (
              <PaletteGroup label={t.nav.favorites} tools={favoriteTools} prefix="fav:" />
            )}
            {recentTools.length > 0 && (
              <PaletteGroup label={t.nav.recent} tools={recentTools} prefix="recent:" />
            )}
            {matches.map((group) => (
              <PaletteGroup key={group.category} label={t.categories[group.category]} tools={group.tools} />
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function PaletteGroup({ label, tools, prefix = "" }: { label: string; tools: ToolInfo[]; prefix?: string }) {
  const messages = useMessages();
  return (
    <CommandGroup className="pb-1">
      <CommandGroupLabel className="px-2 pt-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
        {label}
      </CommandGroupLabel>
      {tools.map((tool) => {
        const texts = messages.tools[tool.id];
        return (
          <CommandItem
            key={`${prefix}${tool.id}`}
            value={`${prefix}${tool.id}`}
            label={texts.name}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[15px] data-highlighted:bg-accent"
          >
            <CommandItemIcon className="flex shrink-0">
              <ToolIcon node={tool.icon} className="size-[18px] text-muted-foreground" />
            </CommandItemIcon>
            <span className="shrink-0">{texts.name}</span>
            <span className="min-w-0 truncate text-sm text-muted-foreground max-sm:hidden">{texts.description}</span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}
