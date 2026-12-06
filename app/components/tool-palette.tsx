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
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";
import { matchesAll, queryWords } from "~/lib/search";
import { loadToolEntries, searchText, type ToolEntry } from "~/lib/tool-entries";
import { categories } from "~/lib/types";

export default function ToolPalette({
  lang,
  open,
  onOpenChange,
}: {
  lang: Lang;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = ui[lang];
  const navigate = useNavigate();
  const [entries, setEntries] = useState<ToolEntry[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open || entries) return;
    let active = true;
    setFailed(false);
    loadToolEntries().then(
      (loaded) => {
        if (active) setEntries(loaded);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [open, entries]);

  const words = queryWords(query);
  const groups = categories
    .map((category) => ({
      category,
      entries: (entries ?? []).filter(
        (entry) => entry.category === category && matchesAll(searchText(entry, lang), words),
      ),
    }))
    .filter((group) => group.entries.length > 0);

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
            const entry = entries?.find((candidate) => candidate.id === value);
            if (!entry) return;
            onOpenChange(false);
            navigate(entry.path[lang]);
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
          {(entries || failed) && (
            <CommandEmpty className="text-center text-sm text-pretty text-muted-foreground data-empty:px-4 data-empty:py-10">
              {failed ? t.toolFailed : t.noResults}
            </CommandEmpty>
          )}
          <CommandList className="min-h-0 overflow-y-auto overscroll-contain p-2 empty:hidden">
            {groups.map((group) => (
              <CommandGroup key={group.category} className="pb-1">
                <CommandGroupLabel className="px-2 pt-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
                  {t.categories[group.category]}
                </CommandGroupLabel>
                {group.entries.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    label={entry.name[lang]}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[15px] data-highlighted:bg-accent"
                  >
                    <CommandItemIcon className="flex shrink-0">
                      <ToolIcon node={entry.icon} className="size-[18px] text-muted-foreground" />
                    </CommandItemIcon>
                    <span className="shrink-0">{entry.name[lang]}</span>
                    <span className="min-w-0 truncate text-sm text-muted-foreground max-sm:hidden">
                      {entry.description[lang]}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
