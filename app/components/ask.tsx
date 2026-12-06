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
import { FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { ArrowRightIcon, ArrowUpIcon, BotIcon, PaperclipIcon, SparklesIcon } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { CopyButton } from "~/components/copy-button";
import { ToolIcon } from "~/components/tool-icon";
import { buttonVariants } from "~/components/ui/button-variants";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { recordUnmatchedAsk } from "~/lib/analytics";
import { type FileKind, kindsOf } from "~/lib/file-kinds";
import { useLiveFxRates } from "~/lib/fx-client";
import { handOff } from "~/lib/handoff";
import { createIntentIndex, type Intent, type IntentIndex, understand } from "~/lib/intent";
import { useNumberLocale } from "~/lib/numbers";
import { startPlan } from "~/lib/plan";
import { toolById, toolHref, tools } from "~/lib/registry";
import { evaluateInstantAnswer, type InstantAnswer, looksLikeFxQuery, smartRankTools } from "~/lib/smart-search";
import type { ToolId } from "~/lib/types";

type Reading = { intent: Intent; plan?: ToolId[]; best?: ToolId; listed: ToolId[]; first?: string };

const indexes = new WeakMap<Messages, IntentIndex>();

function intentIndex(messages: Messages) {
  let index = indexes.get(messages);
  if (!index) {
    index = createIntentIndex(tools.map((tool) => ({ tool, ...messages.tools[tool.id] })));
    indexes.set(messages, index);
  }
  return index;
}

const planValue = "plan";

function read(messages: Messages, query: string, kinds: FileKind[], instantTool?: ToolId): Reading | null {
  if (query.trim().length < 2) return null;
  const intent = understand(intentIndex(messages), query, kinds);
  const plan = intent.steps.length > 1 ? intent.steps : undefined;
  const best = intent.steps.length === 1 ? intent.steps[0] : undefined;
  const smartFallback =
    !intent.kindOnly && intent.matches.length < 4
      ? smartRankTools(
          query,
          tools.map((t) => ({ id: t.id, ...messages.tools[t.id] })),
          6,
        )
      : [];
  const listed = [
    ...new Set([
      ...(instantTool ? [instantTool] : []),
      ...(best ? [best] : []),
      ...intent.matches,
      ...smartFallback,
    ]),
  ].slice(0, 6);
  const first = plan ? planValue : intent.kindOnly && !instantTool ? undefined : listed[0];
  return { intent, plan, best, listed, first };
}

function placeholder(t: Messages["home"]["ask"], files: File[] | undefined, kinds: FileKind[]) {
  if (!files) return t.placeholder;
  return kinds.length > 0 ? t.example(t.fileExamples[kinds[0]]) : t.anyFile;
}

let draft = "";

export function Ask({ files, className }: { files?: File[]; className?: string }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.home.ask;
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(() => draft);
  const locale = useNumberLocale(lang);
  const kinds = files ? kindsOf(files) : [];
  const fxRates = useLiveFxRates(looksLikeFxQuery(query));
  const instant = useMemo(() => evaluateInstantAnswer(query, locale, fxRates), [query, locale, fxRates]);
  const reading = read(messages, query, kinds, instant?.toolId);
  const unmatched = Boolean(reading && !instant && (reading.listed.length === 0 || reading.intent.kindOnly));

  useEffect(() => {
    if (!unmatched) return;
    const timer = window.setTimeout(() => {
      recordUnmatchedAsk(query, lang);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [unmatched, query, lang]);

  function type(value: string) {
    draft = value;
    setQuery(value);
  }

  function run(value: string) {
    if (!reading) return;
    const { intent, listed } = reading;
    const steps = value === planValue ? intent.steps : listed.filter((id) => id === value);
    if (steps.length === 0) return;
    startPlan({ steps, size: intent.size, pages: intent.pages, width: intent.width, format: intent.format });
    draft = "";
    if (files) handOff(files);
    navigate(toolHref(toolById(steps[0]), lang));
  }

  return (
    <Command
      filter={false}
      autoHighlight={!reading?.intent.kindOnly}
      query={query}
      onQueryChange={type}
      onAction={run}
      className={cn("w-full max-w-2xl", className)}
    >
      <div className="flex items-center gap-1 rounded-[1.25rem] border border-foreground/10 bg-card py-2 pr-2 pl-4 shadow-[0_1px_2px_oklch(0_0_0/5%),0_14px_36px_-14px_oklch(0.45_0.1_45/35%)] transition-[border-color] focus-within:border-foreground/30">
        <CommandInput
          ref={input}
          aria-label={files ? t.fileLabel : t.label}
          placeholder={placeholder(t, files, kinds)}
          enterKeyHint="go"
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {!files && (
          <FileInputTrigger aria-label={t.attach} title={t.attach} className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "rounded-full text-muted-foreground")}>
            <PaperclipIcon className="size-[18px]" />
          </FileInputTrigger>
        )}
        <button
          type="button"
          aria-label={t.go}
          title={t.go}
          disabled={!reading?.first}
          onClick={() => reading?.first && run(reading.first)}
          className={cn(buttonVariants({ size: "icon-lg" }), "rounded-full")}
        >
          <ArrowUpIcon className="size-[18px]" />
        </button>
      </div>
      {(reading || instant) && <Results reading={reading} instant={instant} />}
      {!reading && !files && (
        <Examples
          onPick={(example) => {
            type(example);
            input.current?.focus();
          }}
        />
      )}
      {!files && (
        <p className="mt-5 flex items-center justify-center gap-2 text-[13px] text-pretty text-foreground/60">
          <BotIcon aria-hidden className="size-4 shrink-0" />
          {t.agents}
        </p>
      )}
    </Command>
  );
}

function Results({ reading, instant }: { reading: Reading | null; instant: InstantAnswer | null }) {
  const messages = useMessages();
  const t = messages.home.ask;
  const locale = useNumberLocale(useLang());
  const intent = reading?.intent;
  const plan = reading?.plan;
  const best = reading?.best;
  const listed = reading?.listed ?? [];

  function hint(id: ToolId) {
    if (!intent) return undefined;
    if ((id === "image-compress" || id === "pdf-compress") && intent.size) {
      return t.under(`${intent.size.value.toLocaleString(locale)} ${intent.size.unit}`);
    }
    if (id === "pdf-split" && intent.pages) return t.pages(intent.pages);
    if (id === "image-resize" && intent.width) return `${intent.width.toLocaleString(locale)} px`;
    if (id === "image-convert" && intent.format) return intent.format === "jpeg" ? "JPG" : intent.format.toUpperCase();
    return undefined;
  }

  return (
    <div className="mt-2 overflow-hidden rounded-2xl border bg-card text-left shadow-[0_14px_36px_-18px_oklch(0_0_0/25%)]">
      {instant && (
        <div className="flex items-center justify-between gap-3 border-b bg-brand/5 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {instant.swatch ? (
              <span className="size-8 shrink-0 rounded-lg border shadow-xs" style={{ background: instant.swatch }} />
            ) : (
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand">
                <SparklesIcon className="size-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs text-muted-foreground">{instant.expression}</p>
              <p className="truncate font-mono text-base font-semibold tabular-nums">{instant.value}</p>
              {instant.detail && <p className="truncate text-xs text-muted-foreground tabular-nums">{instant.detail}</p>}
            </div>
          </div>
          <CopyButton value={instant.copyValue} size="sm" />
        </div>
      )}
      {intent?.kindOnly && !instant && <p className="px-4 pt-3.5 pb-1 text-sm text-pretty text-muted-foreground">{t.none}</p>}
      <CommandList className="max-h-[min(24rem,50dvh)] overflow-y-auto overscroll-contain p-1.5 empty:hidden">
        {plan && (
          <CommandGroup>
            <CommandGroupLabel className="px-2.5 pt-2 pb-1.5 text-xs font-medium text-muted-foreground">{t.steps(plan.length)}</CommandGroupLabel>
            <CommandItem
              value={planValue}
              label={plan.map((id) => messages.tools[id].name).join(", ")}
              className="flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl px-2.5 py-2.5 data-highlighted:bg-accent"
            >
              {plan.map((id, index) => {
                const note = hint(id);
                return (
                  <Fragment key={id}>
                    {index > 0 && <ArrowRightIcon aria-hidden className="size-3.5 text-muted-foreground" />}
                    <span className="inline-flex items-center gap-2">
                      <span className="grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">
                        {index + 1}
                      </span>
                      <span className="font-medium">{messages.tools[id].name}</span>
                      {note && <span className="text-sm text-muted-foreground">{note}</span>}
                    </span>
                  </Fragment>
                );
              })}
              <span className="ml-auto text-sm text-muted-foreground max-sm:hidden">{t.start}</span>
            </CommandItem>
          </CommandGroup>
        )}
        {listed.length > 0 && (
          <CommandGroup>
            <CommandGroupLabel className="px-2.5 pt-2 pb-1.5 text-xs font-medium text-muted-foreground">
              {plan ? t.orOne : best ? t.best : t.closest}
            </CommandGroupLabel>
            {listed.map((id) => {
              const texts = messages.tools[id];
              return (
                <CommandItem key={id} value={id} label={texts.name} className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 data-highlighted:bg-accent">
                  <CommandItemIcon className="grid size-8 shrink-0 place-items-center rounded-lg border bg-background">
                    <ToolIcon node={toolById(id).icon} className="size-4 text-muted-foreground" />
                  </CommandItemIcon>
                  <span className="grid min-w-0">
                    <span className="truncate font-medium">{texts.name}</span>
                    <span className="truncate text-sm text-muted-foreground">{hint(id) ?? texts.description}</span>
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
      </CommandList>
      {!instant && <CommandEmpty className="text-sm text-pretty text-muted-foreground data-empty:px-4 data-empty:py-5">{t.none}</CommandEmpty>}
    </div>
  );
}

function Examples({ onPick }: { onPick: (example: string) => void }) {
  const t = useMessages().home.ask;
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-2">
      {t.examples.map((example) => (
        <li key={example}>
          <button
            type="button"
            onClick={() => onPick(example)}
            className="rounded-full border border-foreground/10 bg-card/70 px-3.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-card hover:text-foreground"
          >
            {example}
          </button>
        </li>
      ))}
    </ul>
  );
}
