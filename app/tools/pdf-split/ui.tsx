import { cn } from "cn";
import { CheckIcon, DownloadIcon, FileWarningIcon } from "lucide-react";
import { type MouseEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PageThumbnail, type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes, zipFiles } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob } from "~/lib/pdf-edit";
import { planStep } from "~/lib/plan";
import {
  pagesIn,
  parseRanges,
  partName,
  type Quick,
  quickPages,
  type RangeProblem,
  rangesOf,
  rangeText,
  splitPdf,
  splitPlan,
  type SplitMode,
} from "./logic";

type Source = { id: string; file: File };
type Done = { count: number; pages: number; size: number; files: File[] };
type SplitterProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };

const quicks: Quick[] = ["all", "none", "odd", "even"];

export default function PdfSplit({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={open} />
      </WorkspaceEmpty>
    );
  }
  return <Splitter key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Splitter({ lang, file, onFiles }: SplitterProps) {
  const messages = useMessages();
  const t = messages.tools["pdf-split"].ui;
  const state = usePdfPages(file, editProblem);

  if (state.status === "ready") return <Pages lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;

  return (
    <Workspace>
      <Canvas className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={state.status === "loading" ? t.reading : undefined}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        {state.status === "problem" ? (
          <div className="grid flex-1 place-content-center justify-items-center gap-3 py-16 text-center">
            <FileWarningIcon className="size-8 stroke-[1.5] text-muted-foreground" />
            <p className="max-w-sm text-sm text-pretty text-destructive">{messages.pdfProblems[state.problem]}</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-4">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="aspect-[3/4] animate-pulse rounded-sm bg-muted" />
            ))}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}

function Pages({ lang, file, onFiles, data, pages }: SplitterProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-split"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const count = pages.sizes.length;
  const [mode, setMode] = useState<SplitMode>("ranges");
  const [text, setText] = useState(() => planStep("pdf-split")?.pages ?? "");
  const [separate, setSeparate] = useState(false);
  const anchor = useRef<number | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const parsed = mode === "each" ? null : parseRanges(text, count);
  const problem: RangeProblem | null = parsed && !parsed.ok ? parsed.problem : null;
  const ranges = parsed?.ok ? parsed.ranges : [];
  const parts = splitPlan(mode, ranges, separate, count);
  const chosen = new Set(pagesIn(ranges));
  const invalid = problem !== null && problem.kind !== "empty";
  const groups = new Map<number, number>();
  if (separate && ranges.length > 1) ranges.forEach((range, index) => pagesIn([range]).forEach((page) => groups.set(page, index + 1)));

  function choose(picked: Iterable<number>) {
    setText(rangeText(rangesOf(picked)));
    setDone(null);
  }

  function toggle(page: number, event: MouseEvent) {
    const start = anchor.current;
    if (event.shiftKey && start !== null) {
      const [from, to] = start < page ? [start, page] : [page, start];
      choose([...chosen, ...Array.from({ length: to - from + 1 }, (_, index) => from + index)]);
    } else {
      const next = new Set(chosen);
      if (next.has(page)) next.delete(page);
      else next.add(page);
      choose(next);
    }
    anchor.current = page;
  }

  function describe(problem: RangeProblem) {
    if (problem.kind === "empty") return t.empty;
    if (problem.kind === "unreadable") return t.unreadable(problem.text);
    if (problem.kind === "missing") return t.missing(problem.page, count);
    return t.reversed(problem.from, problem.to);
  }

  function note() {
    if (done) {
      const size = formatBytes(done.size, locale);
      return done.count === 1 ? t.doneOne(done.pages, size) : t.doneMany(done.count, size);
    }
    if (problem) return describe(problem);
    if (parts.length === 1) return t.one(pagesIn(parts[0]).length);
    if (parts.length > 1) return t.many(parts.length);
    return null;
  }

  async function split() {
    setWorking(true);
    try {
      const files = await splitPdf(data, parts);
      const names = parts.map((part) => partName(file.name, part, t.names));
      const results = files.map((bytes, index) => new File([pdfBlob(bytes)], names[index], { type: "application/pdf" }));
      if (files.length === 1) {
        saveBlob(results[0], names[0]);
        setDone({ count: 1, pages: pagesIn(parts[0]).length, size: files[0].length, files: results });
        return;
      }
      const zip = zipFiles(files.map((bytes, index) => ({ name: names[index], data: bytes })));
      saveBlob(zip, `${baseName(file.name)}.zip`);
      setDone({ count: files.length, pages: 0, size: zip.size, files: results });
    } finally {
      setWorking(false);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-4 gap-y-5 select-none @5xl/main:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]">
          {pages.sizes.map((_, index) => {
            const page = index + 1;
            const picked = mode === "ranges" && chosen.has(page);
            return (
              <li key={page}>
                {mode === "ranges" ? (
                  <button
                    type="button"
                    aria-pressed={picked}
                    aria-label={t.page(page)}
                    onClick={(event) => toggle(page, event)}
                    className="group grid w-full gap-1.5 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="relative block transition-transform duration-200 group-hover:-translate-y-0.5">
                      <PageThumbnail pages={pages} index={index} />
                      <span
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute inset-0 rounded-sm ring-foreground transition-shadow duration-200",
                          picked ? "ring-2" : "ring-0 group-hover:ring-1 group-hover:ring-foreground/25",
                        )}
                      />
                      {picked && (
                        <span className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">
                          {groups.get(page) ?? <CheckIcon className="size-3.5" strokeWidth={3} />}
                        </span>
                      )}
                    </span>
                    <span className="text-center text-[13px] text-muted-foreground tabular-nums group-aria-pressed:font-medium group-aria-pressed:text-foreground">
                      {page}
                    </span>
                  </button>
                ) : (
                  <div className="grid gap-1.5">
                    <PageThumbnail pages={pages} index={index} />
                    <span className="text-center text-[13px] text-muted-foreground tabular-nums">{page}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Canvas>
      <Panel aria-label={texts.name}>
        <PanelGroup label={t.mode} labelId={`${id}-mode`}>
          <SegmentedControl
            aria-labelledby={`${id}-mode`}
            value={mode}
            onValueChange={(value) => {
              setMode(value);
              setDone(null);
            }}
            options={[
              { value: "ranges", label: t.modes.ranges },
              { value: "each", label: t.modes.each },
            ]}
          />
        </PanelGroup>
        {mode === "ranges" && (
          <PanelGroup label={t.range} labelId={`${id}-pages`}>
            <Input
              aria-labelledby={`${id}-pages`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setDone(null);
              }}
              placeholder="1-3, 5, 8-10"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalid}
              aria-describedby={`${id}-note`}
              className="tabular-nums"
            />
            <div className="-mx-2 flex flex-wrap">
              {quicks.map((quick) => (
                <Button key={quick} variant="ghost" size="sm" className="text-muted-foreground" onClick={() => choose(quickPages(quick, count))}>
                  {t.quick[quick]}
                </Button>
              ))}
            </div>
            <Label className="flex w-fit items-center gap-2 font-normal">
              <Checkbox
                checked={separate}
                onCheckedChange={(checked) => {
                  setSeparate(checked === true);
                  setDone(null);
                }}
              />
              {t.separate}
            </Label>
          </PanelGroup>
        )}
        <PanelResult>
          <p
            id={`${id}-note`}
            aria-live="polite"
            className={cn("min-h-5 text-sm text-pretty tabular-nums", invalid ? "text-destructive" : "text-muted-foreground")}
          >
            {note()}
          </p>
          <Button size="lg" className="w-full" disabled={parts.length === 0 || working} onClick={split}>
            <DownloadIcon />
            {t.split}
          </Button>
          {done && <ContinueWith className="w-full justify-center" files={() => done.files} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
