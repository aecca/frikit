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
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { CopyButton } from "~/components/copy-button";
import { ArrowRightIcon, ArrowUpIcon, LockKeyholeIcon, PaperclipIcon, RefreshCwIcon } from "~/components/icons";
import { buttonVariants } from "~/components/ui/button-variants";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { recordUnmatchedAsk } from "~/lib/analytics";
import { type FileKind, kindsOf } from "~/lib/file-kinds";
import { useLiveFxRates } from "~/lib/fx-client";
import { handOff } from "~/lib/handoff";
import type { Answer } from "~/lib/instant";
import { createIntentIndex, type Intent, type IntentIndex, understand } from "~/lib/intent";
import { numberLocale, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { startPlan } from "~/lib/plan";
import { toolById, toolHref, tools } from "~/lib/registry";
import { evaluateInstantAnswer, type InstantAnswer as Quick, looksLikeFxQuery, smartRankTools } from "~/lib/smart-search";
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
    !instantTool && !intent.kindOnly && intent.matches.length < 4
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

const exampleTools: ToolId[] = ["remove-background", "percentage", "pdf-split"];

let draft = "";

function fromQuick(found: Quick): Answer | null {
  if (!found.toolId) return null;
  return {
    tool: found.toolId,
    label: found.expression,
    value: found.value,
    detail: found.detail,
    copy: found.copyValue,
    swatch: found.swatch,
    mono: found.kind === "jwt" || found.kind === "uuid",
  };
}

function answerLater(value: string, lang: Lang, show: (answer: Answer | null) => void) {
  void import("~/lib/instant").then(({ instantAnswer }) => {
    if (draft === value) show(instantAnswer(value, lang, numberLocale(lang)));
  });
}

export function Ask({ files, className }: { files?: File[]; className?: string }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.home.ask;
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(() => draft);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const locale = useNumberLocale(lang);
  const kinds = files ? kindsOf(files) : [];
  const answering = !files;
  const fxRates = useLiveFxRates(answering && looksLikeFxQuery(query));
  const quick = useMemo(() => (answering ? evaluateInstantAnswer(query, locale, fxRates) : null), [answering, query, locale, fxRates]);
  const shown = answer ?? (quick ? fromQuick(quick) : null);
  const reading = read(messages, query, kinds, shown?.tool);
  const unmatched = !shown && Boolean(reading && (reading.listed.length === 0 || reading.intent.kindOnly));

  useEffect(() => {
    if (answering && draft) answerLater(draft, lang, setAnswer);
  }, [answering, lang]);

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
    if (answering) answerLater(value, lang, setAnswer);
  }

  function run(value: string) {
    if (!reading) return;
    const { intent, listed } = reading;
    const steps = value === planValue ? intent.steps : listed.filter((id) => id === value);
    if (steps.length === 0) return;
    startPlan({ steps, size: intent.size, pages: intent.pages, width: intent.width, format: intent.format });
    draft = "";
    if (files) handOff(files);
    navigate(toolHref(toolById(steps[0]), lang), { viewTransition: true });
  }

  return (
    <Command
      filter={false}
      autoHighlight={!reading?.intent.kindOnly}
      query={query}
      onQueryChange={type}
      onAction={run}
      className={cn("w-full max-w-[42rem]", className)}
    >
      <div className="rounded-[16px] border border-foreground/[0.12] bg-card text-left shadow-[0_1px_2px_oklch(0_0_0/4%)] transition-[border-color,box-shadow] duration-200 focus-within:border-foreground/25 focus-within:shadow-[0_1px_2px_oklch(0_0_0/4%),0_0_0_4px_oklch(0_0_0/4%)] group-data-dragging/drop:border-foreground/40 group-data-dragging/drop:shadow-[0_0_0_4px_oklch(0_0_0/6%)] dark:focus-within:shadow-[0_0_0_4px_oklch(1_0_0/6%)]">
        <CommandInput
          ref={input}
          data-search=""
          aria-label={files ? t.fileLabel : t.label}
          placeholder={placeholder(t, files, kinds)}
          enterKeyHint="go"
          className="block h-14 w-full bg-transparent px-4.5 text-[16px] outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-3 pr-2.5 pb-2.5 pl-2.5">
          {!files && (
            <FileInputTrigger className="inline-flex h-8 items-center gap-1.5 rounded-md border border-foreground/[0.12] pr-3 pl-2.5 text-[13px] text-foreground/75 transition-colors hover:border-foreground/25 hover:text-foreground">
              <PaperclipIcon className="size-3.5" />
              {t.attach}
            </FileInputTrigger>
          )}
          <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground max-sm:hidden">
            <LockKeyholeIcon className="size-3.5" />
            {files ? messages.app.frame.local : messages.home.free}
          </span>
          <button
            type="button"
            aria-label={t.go}
            title={t.go}
            disabled={!reading?.first}
            onClick={() => reading?.first && run(reading.first)}
            className="ml-auto grid size-8 place-items-center rounded-md bg-primary text-primary-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--primary),var(--background)_12%)] disabled:bg-foreground/[0.07] disabled:text-foreground/30"
          >
            <ArrowUpIcon className="size-4" />
          </button>
        </div>
      </div>
      {!files && !reading && (
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[12.5px] text-muted-foreground sm:hidden">
          <LockKeyholeIcon className="size-3.5" />
          {messages.home.free}
        </p>
      )}
      {reading ? (
        <div className="mt-2 animate-in overflow-hidden rounded-[16px] border border-foreground/[0.1] bg-card text-left shadow-[0_14px_36px_-18px_oklch(0_0_0/22%)] duration-200 fade-in-0 slide-in-from-top-1 motion-reduce:animate-none">
          {shown && <InstantAnswer answer={shown} onAgain={() => answerLater(query, lang, setAnswer)} />}
          <Results reading={reading} answered={shown?.tool} />
        </div>
      ) : (
        <CommandList hidden />
      )}
      {!reading && !files && (
        <Examples
          onPick={(example) => {
            type(example);
            input.current?.focus();
          }}
        />
      )}
    </Command>
  );
}

function InstantAnswer({ answer, onAgain }: { answer: Answer; onAgain: () => void }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.home.ask;
  const tool = toolById(answer.tool);
  return (
    <section className="animate-in px-4 pt-3.5 pb-4 duration-200 fade-in-0 motion-reduce:animate-none">
      <p className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
        <ToolIcon tool={tool} className="size-4 text-(--tone)" />
        <span className="min-w-0 truncate">{answer.label ?? messages.tools[answer.tool].name}</span>
      </p>
      {answer.qr && (
        <img alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(answer.qr)}`} className="mt-3 size-32 rounded-lg border bg-white" />
      )}
      <div className="mt-2.5 flex items-center gap-3">
        {answer.swatch && <span className="size-8 shrink-0 rounded-md border" style={{ background: answer.swatch }} />}
        <output
          className={cn(
            "min-w-0 text-[19px] leading-snug font-semibold tracking-[-0.01em] break-words",
            answer.mono && "font-mono text-[15.5px] font-medium tracking-normal break-all",
          )}
        >
          <span key={answer.value} className="block animate-in duration-200 fade-in-0 slide-in-from-bottom-1.5 motion-reduce:animate-none">
            {answer.value}
          </span>
        </output>
      </div>
      {answer.detail && <p className="mt-1 text-[13px] break-all text-muted-foreground">{answer.detail}</p>}
      <div className="mt-3.5 flex items-center gap-1.5">
        <CopyButton value={answer.copy ?? answer.value} size="sm" />
        {answer.fresh && (
          <button type="button" onClick={onAgain} aria-label={t.again} title={t.again} className={buttonVariants({ variant: "outline", size: "icon" })}>
            <RefreshCwIcon />
          </button>
        )}
        <Link viewTransition
          to={toolHref(tool, lang)}
          className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {t.openTool}
          <ArrowRightIcon className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}

function Results({ reading, answered }: { reading: Reading; answered?: ToolId }) {
  const messages = useMessages();
  const t = messages.home.ask;
  const locale = useNumberLocale(useLang());
  const { intent, plan, best } = reading;
  const listed = reading.listed.filter((id) => id !== answered);
  const quiet = Boolean(answered);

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
    <>
      {intent.kindOnly && !quiet && <p className="px-4 pt-3.5 pb-1 text-sm text-pretty text-muted-foreground">{t.none}</p>}
      <CommandList className={cn("max-h-[min(24rem,50dvh)] overflow-y-auto overscroll-contain p-1.5 empty:hidden", quiet && "border-t")}>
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
                    {index > 0 && <ArrowRightIcon className="size-3.5 text-muted-foreground" />}
                    <span className="inline-flex items-center gap-2">
                      <ToolIcon tool={toolById(id)} className="size-[18px] text-(--tone)" />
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
                  <CommandItemIcon className="grid size-8 shrink-0 place-items-center">
                    <ToolIcon tool={toolById(id)} className="size-5 text-(--tone)" />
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
      {!quiet && <CommandEmpty className="text-sm text-pretty text-muted-foreground data-empty:px-4 data-empty:py-5">{t.none}</CommandEmpty>}
    </>
  );
}

function Examples({ onPick }: { onPick: (example: string) => void }) {
  const t = useMessages().home.ask;
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-2 [scrollbar-width:none] @max-lg/main:-mx-5 @max-lg/main:flex-nowrap @max-lg/main:justify-start @max-lg/main:overflow-x-auto @max-lg/main:px-5">
      {t.examples.map((example, index) => (
        <li key={example} className="shrink-0">
          <button
            type="button"
            onClick={() => onPick(example)}
            className="flex h-8 items-center gap-2 rounded-md border border-foreground/[0.11] pr-3.5 pl-3 text-[13px] text-foreground/75 transition-colors duration-150 hover:border-foreground/25 hover:text-foreground"
          >
            <ToolIcon tool={toolById(exampleTools[index])} className="size-3.5 text-(--tone)" />
            {example}
          </button>
        </li>
      ))}
    </ul>
  );
}
