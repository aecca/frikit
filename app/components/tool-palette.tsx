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
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Fragment, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { CopyButton } from "~/components/copy-button";
import { ToolIcon } from "~/components/tool-icon";
import { ArrowRightIcon, SearchIcon } from "~/components/icons";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { shownIn, visitorView } from "~/lib/country";
import { useLiveFxRates } from "~/lib/fx-client";
import { createIntentIndex, type IntentIndex, understand } from "~/lib/intent";
import { useNumberLocale } from "~/lib/numbers";
import { startPlan } from "~/lib/plan";
import { groups, toolById, toolHref, tools } from "~/lib/registry";
import { evaluateInstantAnswer, looksLikeFxQuery, smartRankTools } from "~/lib/smart-search";
import { useShelf } from "~/lib/shelf";
import type { ToolId, ToolInfo } from "~/lib/types";

const intentIndexes = new WeakMap<Messages, IntentIndex>();

function getIntentIndex(messages: Messages) {
  let index = intentIndexes.get(messages);
  if (!index) {
    index = createIntentIndex(tools.map((tool) => ({ tool, ...messages.tools[tool.id] })));
    intentIndexes.set(messages, index);
  }
  return index;
}

export default function ToolPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const locale = useNumberLocale(lang);
  const navigate = useNavigate();
  const { starred, recent } = useShelf();
  const [query, setQuery] = useState("");
  const content = useRef<HTMLDivElement>(null);
  useShortcut("mod+k", () => onOpenChange(false), { layer: content });

  const trimmed = query.trim();
  const entries = useMemo(() => tools.map((tool) => ({ id: tool.id, ...messages.tools[tool.id] })), [messages]);
  const fxRates = useLiveFxRates(looksLikeFxQuery(trimmed));
  const instant = useMemo(() => evaluateInstantAnswer(trimmed, locale, fxRates), [trimmed, locale, fxRates]);

  const intent = useMemo(
    () => (trimmed.length >= 2 ? understand(getIntentIndex(messages), trimmed, []) : null),
    [messages, trimmed],
  );

  const plan = intent && intent.steps.length > 1 ? intent.steps : null;

  const smartTools = useMemo(() => {
    if (!trimmed) return [];
    const ranked = smartRankTools(trimmed, entries, 16);
    const merged = [
      ...new Set([
        ...(instant?.toolId ? [instant.toolId] : []),
        ...(intent?.steps ?? []),
        ...(intent?.matches ?? []),
        ...ranked,
      ]),
    ];
    return merged.slice(0, 14).map(toolById);
  }, [trimmed, entries, intent, instant]);

  const view = visitorView();
  const favoriteTools = !trimmed ? starred.map(toolById) : [];
  const starredSet = new Set(starred);
  const recentTools = !trimmed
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
      <DialogContent ref={content} className="fixed top-[min(12vh,7rem)] left-1/2 z-50 flex max-h-[min(34rem,calc(100dvh-2rem))] w-[min(40rem,calc(100%-1.5rem))] -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg transition-[opacity,translate] duration-150 ease-out outline-none data-ending-style:opacity-0 data-starting-style:translate-y-1.5 data-starting-style:opacity-0 data-[keyboard]:top-3">
        <DialogTitle className="sr-only">{t.search}</DialogTitle>
        <Command
          filter={false}
          query={query}
          onQueryChange={setQuery}
          pendingAnnouncement={t.working}
          onAction={(value) => {
            onOpenChange(false);
            if (value === "plan" && plan && intent) {
              startPlan({ steps: plan, size: intent.size, pages: intent.pages, width: intent.width, format: intent.format });
              navigate(toolHref(toolById(plan[0]), lang), { viewTransition: true });
              return;
            }
            const id = value.replace(/^(?:fav|recent):/, "") as ToolId;
            if (intent && (intent.size || intent.pages || intent.width || intent.format)) {
              startPlan({ steps: [id], size: intent.size, pages: intent.pages, width: intent.width, format: intent.format });
            }
            navigate(toolHref(toolById(id), lang), { viewTransition: true });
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

          {instant && (
            <div className="flex animate-in items-center justify-between gap-3 border-b bg-muted/35 px-4 py-3 duration-200 fade-in-0">
              <div className="flex min-w-0 items-center gap-3">
                {instant.swatch ? (
                  <span className="size-8 shrink-0 rounded-lg border shadow-xs" style={{ background: instant.swatch }} />
                ) : (
                  instant.toolId && (
                    <span className="grid size-8 shrink-0 place-items-center">
                      <ToolIcon tool={toolById(instant.toolId)} className="size-5 text-(--tone)" />
                    </span>
                  )
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs text-muted-foreground">{instant.expression}</p>
                  <p key={instant.value} className="truncate font-mono text-base font-semibold tabular-nums animate-in duration-200 fade-in-0 slide-in-from-bottom-1.5 motion-reduce:animate-none">{instant.value}</p>
                  {instant.detail && <p className="truncate text-xs text-muted-foreground tabular-nums">{instant.detail}</p>}
                </div>
              </div>
              <CopyButton value={instant.copyValue} size="sm" />
            </div>
          )}

          {!instant && (
            <CommandEmpty className="text-center text-sm text-pretty text-muted-foreground data-empty:px-4 data-empty:py-10">
              {t.noResults}
            </CommandEmpty>
          )}

          <CommandList className="min-h-0 overflow-y-auto overscroll-contain p-2 empty:hidden">
            {plan && (
              <CommandGroup className="pb-1">
                <CommandGroupLabel className="px-2 pt-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
                  {messages.home.ask.steps(plan.length)}
                </CommandGroupLabel>
                <CommandItem
                  value="plan"
                  label={plan.map((id) => messages.tools[id].name).join(", ")}
                  className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2 py-2 text-[14.5px] data-highlighted:bg-accent"
                >
                  {plan.map((id, idx) => (
                    <Fragment key={id}>
                      {idx > 0 && <ArrowRightIcon aria-hidden className="size-3.5 text-muted-foreground" />}
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">
                          {idx + 1}
                        </span>
                        {messages.tools[id].name}
                      </span>
                    </Fragment>
                  ))}
                </CommandItem>
              </CommandGroup>
            )}

            {trimmed ? (
              smartTools.length > 0 && <PaletteGroup label={messages.home.ask.closest} tools={smartTools} />
            ) : (
              <>
                {favoriteTools.length > 0 && <PaletteGroup label={t.nav.favorites} tools={favoriteTools} prefix="fav:" />}
                {recentTools.length > 0 && <PaletteGroup label={t.nav.recent} tools={recentTools} prefix="recent:" />}
                {groups.map((group) => (
                  <PaletteGroup key={group.category} label={t.categories[group.category]} tools={group.tools.filter((tool) => shownIn(tool, view))} />
                ))}
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function PaletteGroup({ label, tools: list, prefix = "" }: { label: string; tools: ToolInfo[]; prefix?: string }) {
  const messages = useMessages();
  return (
    <CommandGroup className="pb-1">
      <CommandGroupLabel className="px-2 pt-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
        {label}
      </CommandGroupLabel>
      {list.map((tool) => {
        const texts = messages.tools[tool.id];
        return (
          <CommandItem
            key={`${prefix}${tool.id}`}
            value={`${prefix}${tool.id}`}
            label={texts.name}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[15px] data-highlighted:bg-accent"
          >
            <CommandItemIcon className="flex shrink-0">
              <ToolIcon tool={tool} className="size-[18px] text-(--tone)" />
            </CommandItemIcon>
            <span className="shrink-0">{texts.name}</span>
            <span className="min-w-0 truncate text-sm text-muted-foreground max-sm:hidden">{texts.description}</span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}
