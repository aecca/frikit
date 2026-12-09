import { cn } from "cn";
import { type MouseEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, CheckBoldIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { PageThumbnail, type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, PdfLoading } from "~/components/pdf-workspace";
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
import { pagesIn, parseRanges, type Quick, quickPages, type RangeProblem, rangesOf, rangeText } from "~/lib/page-ranges";
import { partName, splitPdf, splitPlan } from "./logic";
import { useLinkedOption } from "~/lib/tool-options";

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
  const state = usePdfPages(file, editProblem);
  if (state.status === "ready") return <Pages lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function Pages({ lang, file, onFiles, data, pages }: SplitterProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-split"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const count = pages.sizes.length;
  const pageNumbers = Array.from({ length: count }, (_, index) => index + 1);
  const [mode, setMode] = useLinkedOption("pdf-split", "mode", "ranges");
  const [text, setText] = useLinkedOption("pdf-split", "pages", "");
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
        <CanvasPageGrid>
          {pageNumbers.map((page) => {
            const index = page - 1;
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
                          {groups.get(page) ?? <CheckBoldIcon className="size-3.5" />}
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
        </CanvasPageGrid>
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
          <MainButton size="lg" className="w-full" disabled={parts.length === 0 || working} onClick={split}>
            <DownloadIcon />
            {t.split}
          </MainButton>
          {done && <ContinueWith className="w-full justify-center" files={() => done.files} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
