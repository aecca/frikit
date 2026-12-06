import { cn } from "cn";
import { ArrowLeftRightIcon, ChevronLeftIcon, ChevronRightIcon, FileTextIcon, LoaderCircleIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { FileDrop } from "~/components/file-drop";
import { type PdfPages, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { formatBytes } from "~/lib/files";
import { takeFiles } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { comparePdfPages, extractDocumentPagesText, type PageDiff, type PdfComparison } from "./logic";

type ViewMode = "curtain" | "side" | "text";
type Pair = { left: File | null; right: File | null };
type Texts = Messages["tools"]["pdf-compare"]["ui"];

function pageStatus(t: Texts, pageDiff: PageDiff | undefined) {
  if (!pageDiff) return t.analyzing;
  if (pageDiff.status === "same") return t.status.same;
  if (pageDiff.status === "onlyLeft") return t.status.onlyLeft;
  if (pageDiff.status === "onlyRight") return t.status.onlyRight;
  return t.pageDelta(pageDiff.comparison.added, pageDiff.comparison.removed);
}

export default function PdfCompare({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-compare"].ui;
  const [pair, setPair] = useState<Pair>({ left: null, right: null });

  useEffect(() => {
    const handed = takeFiles(["pdf"], true);
    if (handed.length >= 2) setPair({ left: handed[0], right: handed[1] });
    else if (handed.length === 1) setPair({ left: handed[0], right: null });
  }, []);

  function setSlot(side: "left" | "right", files: File[]) {
    if (files.length >= 2) {
      setPair({ left: files[0], right: files[1] });
      return;
    }
    const chosen = files[0];
    if (!chosen) return;
    setPair((current) => (side === "left" ? { ...current, left: chosen } : { ...current, right: chosen }));
  }

  function swap() {
    setPair((current) => ({ left: current.right, right: current.left }));
  }

  if (!pair.left || !pair.right) {
    return (
      <WorkspaceEmpty className="mx-auto w-full max-w-5xl justify-center gap-6">
        <div className="grid gap-4 md:grid-cols-2">
          <SlotCard
            lang={lang}
            badge="A"
            title={t.originalLabel}
            file={pair.left}
            onFiles={(files) => setSlot("left", files)}
          />
          <SlotCard
            lang={lang}
            badge="B"
            title={t.revisedLabel}
            file={pair.right}
            onFiles={(files) => setSlot("right", files)}
          />
        </div>
        <p className="text-center text-sm text-muted-foreground">{t.twoFilesHint}</p>
      </WorkspaceEmpty>
    );
  }

  return (
    <CompareLoader
      key={`${pair.left.name}:${pair.left.size}:${pair.right.name}:${pair.right.size}`}
      lang={lang}
      leftFile={pair.left}
      rightFile={pair.right}
      onLeft={(files) => setSlot("left", files)}
      onRight={(files) => setSlot("right", files)}
      onSwap={swap}
    />
  );
}

function SlotCard({
  lang,
  badge,
  title,
  file,
  onFiles,
}: {
  lang: Lang;
  badge: string;
  title: string;
  file: File | null;
  onFiles: (files: File[]) => void;
}) {
  const locale = useNumberLocale(lang);
  return (
    <div className="grid content-start gap-3 rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-md bg-muted text-xs font-semibold">{badge}</span>
        <span className="text-sm font-semibold">{title}</span>
      </div>
      {file ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/40 px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{formatBytes(file.size, locale)}</p>
            </div>
          </div>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </div>
      ) : (
        <FileDrop lang={lang} kind="pdf" multiple onFiles={onFiles} />
      )}
    </div>
  );
}

function CompareLoader({
  lang,
  leftFile,
  rightFile,
  onLeft,
  onRight,
  onSwap,
}: {
  lang: Lang;
  leftFile: File;
  rightFile: File;
  onLeft: (files: File[]) => void;
  onRight: (files: File[]) => void;
  onSwap: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["pdf-compare"].ui;
  const leftState = usePdfPages(leftFile);
  const rightState = usePdfPages(rightFile);

  if (leftState.status === "problem" || rightState.status === "problem") {
    return (
      <WorkspaceEmpty className="mx-auto w-full max-w-5xl gap-4">
        <div className="grid gap-3 rounded-xl border bg-card p-5">
          {leftState.status === "problem" && (
            <p role="alert" className="text-sm text-destructive">
              A ({leftFile.name}): {messages.pdfProblems[leftState.problem]}
            </p>
          )}
          {rightState.status === "problem" && (
            <p role="alert" className="text-sm text-destructive">
              B ({rightFile.name}): {messages.pdfProblems[rightState.problem]}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <FileDrop lang={lang} kind="pdf" compact onFiles={onLeft} />
            <FileDrop lang={lang} kind="pdf" compact onFiles={onRight} />
          </div>
        </div>
      </WorkspaceEmpty>
    );
  }

  if (leftState.status !== "ready" || rightState.status !== "ready") {
    return (
      <WorkspaceEmpty className="items-center justify-center gap-3 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-6 animate-spin" />
        <p>{t.reading}</p>
      </WorkspaceEmpty>
    );
  }

  return (
    <CompareStage
      lang={lang}
      leftFile={leftFile}
      rightFile={rightFile}
      leftPages={leftState.pages}
      rightPages={rightState.pages}
      onLeft={onLeft}
      onRight={onRight}
      onSwap={onSwap}
    />
  );
}

function CompareStage({
  lang,
  leftFile,
  rightFile,
  leftPages,
  rightPages,
  onLeft,
  onRight,
  onSwap,
}: {
  lang: Lang;
  leftFile: File;
  rightFile: File;
  leftPages: PdfPages;
  rightPages: PdfPages;
  onLeft: (files: File[]) => void;
  onRight: (files: File[]) => void;
  onSwap: () => void;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const id = useId();
  const totalPages = Math.max(leftPages.sizes.length, rightPages.sizes.length);
  const [pageIndex, setPageIndex] = useState(0);
  const [mode, setMode] = useState<ViewMode>("curtain");
  const [comparison, setComparison] = useState<PdfComparison | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      extractDocumentPagesText(leftPages.document),
      extractDocumentPagesText(rightPages.document),
    ])
      .then(([leftText, rightText]) => {
        if (!cancelled) setComparison(comparePdfPages(leftText, rightText));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [leftPages, rightPages]);

  const hasLeft = pageIndex < leftPages.sizes.length;
  const hasRight = pageIndex < rightPages.sizes.length;
  const previewWidth = mode === "side" ? 460 : 720;
  const leftUrl = usePagePreview(hasLeft ? leftPages : undefined, pageIndex, hasLeft ? previewWidth : undefined);
  const rightUrl = usePagePreview(hasRight ? rightPages : undefined, pageIndex, hasRight ? previewWidth : undefined);

  const pageDiff = comparison?.pages[pageIndex];
  const changedPages = comparison?.changedPages ?? [];

  function jumpToNextChange() {
    if (changedPages.length === 0) return;
    const next = changedPages.find((idx) => idx > pageIndex) ?? changedPages[0];
    setPageIndex(next);
  }

  return (
    <Workspace>
      <Canvas aria-label={t.workspaceLabel}>
        <CanvasBar
          title={t.pageOf(pageIndex + 1, totalPages)}
          meta={pageStatus(t, pageDiff)}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.prevPage}
            disabled={pageIndex === 0}
            onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.nextPage}
            disabled={pageIndex >= totalPages - 1}
            onClick={() => setPageIndex((i) => Math.min(totalPages - 1, i + 1))}
          >
            <ChevronRightIcon />
          </Button>
        </CanvasBar>

        {mode === "curtain" && (
          <CompareView
            key={`curtain-${pageIndex}`}
            before={leftUrl ?? undefined}
            after={rightUrl ?? undefined}
            beforeLabel="A"
            afterLabel="B"
            label={t.sliderLabel}
          />
        )}

        {mode === "side" && (
          <div className="grid flex-1 items-start gap-4 md:grid-cols-2">
            <PagePane badge="A" name={leftFile.name} url={leftUrl} missing={!hasLeft} missingLabel={t.noPage} />
            <PagePane badge="B" name={rightFile.name} url={rightUrl} missing={!hasRight} missingLabel={t.noPage} />
          </div>
        )}

        {mode === "text" && <TextDiff pageDiff={pageDiff} />}

        {totalPages > 1 && (
          <ul className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {Array.from({ length: totalPages }, (_, index) => {
              const status = comparison?.pages[index]?.status;
              const changed = status !== undefined && status !== "same";
              return (
                <li key={index} className="shrink-0">
                  <button
                    type="button"
                    aria-current={index === pageIndex ? "page" : undefined}
                    onClick={() => setPageIndex(index)}
                    className={cn(
                      "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors",
                      index === pageIndex
                        ? "border-foreground bg-foreground text-background"
                        : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                    )}
                  >
                    <span>{index + 1}</span>
                    {changed && (
                      <span
                        aria-hidden
                        className={cn("size-1.5 rounded-full", index === pageIndex ? "bg-brand" : "bg-brand")}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Canvas>

      <Panel aria-label={t.panelLabel}>
        <PanelGroup label={t.viewMode} labelId={`${id}-view`}>
          <SegmentedControl
            aria-labelledby={`${id}-view`}
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "curtain", label: t.views.curtain },
              { value: "side", label: t.views.side },
              { value: "text", label: t.views.text },
            ]}
          />
        </PanelGroup>

        <PanelGroup label={t.documents}>
          <div className="grid gap-2">
            <DocRow badge="A" file={leftFile} pages={leftPages.sizes.length} lang={lang} onFiles={onLeft} />
            <DocRow badge="B" file={rightFile} pages={rightPages.sizes.length} lang={lang} onFiles={onRight} />
            <Button variant="outline" size="sm" onClick={onSwap} className="w-full gap-1.5">
              <ArrowLeftRightIcon className="size-3.5" />
              {t.swap}
            </Button>
          </div>
        </PanelGroup>

        <Result comparison={comparison} onNext={jumpToNextChange} />
      </Panel>
    </Workspace>
  );
}

function TextDiff({ pageDiff }: { pageDiff?: PageDiff }) {
  const t = useMessages().tools["pdf-compare"].ui;
  return (
    <div className="flex-1 overflow-auto rounded-xl border bg-card p-5 text-[14.5px] leading-relaxed">
      {!pageDiff ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
          {t.analyzing}
        </p>
      ) : pageDiff.leftText === "" && pageDiff.rightText === "" ? (
        <p className="text-sm text-muted-foreground">{t.noTextOnPage}</p>
      ) : pageDiff.comparison.changes === 0 ? (
        <div className="grid gap-3">
          <p className="text-xs font-medium text-success">{t.identicalText}</p>
          <p className="whitespace-pre-wrap text-muted-foreground">{pageDiff.leftText}</p>
        </div>
      ) : (
        <div className="whitespace-pre-wrap">
          {pageDiff.comparison.parts.map((part, index) => {
            if (part.type === "equal") return <span key={index}>{part.text}</span>;
            if (part.type === "removed") {
              return (
                <del key={index} className="rounded-xs bg-destructive/15 px-0.5 text-destructive line-through">
                  {part.text}
                </del>
              );
            }
            return (
              <ins key={index} className="rounded-xs bg-success/15 px-0.5 text-success no-underline">
                {part.text}
              </ins>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Result({ comparison, onNext }: { comparison: PdfComparison | null; onNext: () => void }) {
  const t = useMessages().tools["pdf-compare"].ui;
  const changedPages = comparison?.changedPages ?? [];
  return (
    <PanelResult>
      <div aria-live="polite" className="grid gap-1">
        {!comparison ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
            {t.analyzing}
          </p>
        ) : comparison.changedPages.length === 0 ? (
          <p className="text-sm font-medium text-success">{t.allSame}</p>
        ) : (
          <>
            <p className="text-sm font-medium">{t.changedSummary(comparison.changedPages.length, comparison.pageCount)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t.wordTotals(comparison.totalAdded, comparison.totalRemoved)}
            </p>
          </>
        )}
      </div>
      {changedPages.length > 0 && (
        <Button variant="outline" size="sm" onClick={onNext} className="w-full">
          {t.nextChange}
        </Button>
      )}
    </PanelResult>
  );
}

function PagePane({
  badge,
  name,
  url,
  missing,
  missingLabel,
}: {
  badge: string;
  name: string;
  url: string | null;
  missing: boolean;
  missingLabel: string;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="grid size-5 shrink-0 place-items-center rounded bg-card font-semibold text-foreground ring-1 ring-border">
          {badge}
        </span>
        <span className="truncate">{name}</span>
      </div>
      <div className="grid min-h-72 place-items-center overflow-hidden rounded-lg border bg-card p-2">
        {missing ? (
          <p className="text-xs text-muted-foreground">{missingLabel}</p>
        ) : url ? (
          <img src={url} alt="" draggable={false} className="max-h-[65dvh] w-auto max-w-full rounded-xs shadow-xs" />
        ) : (
          <LoaderCircleIcon aria-hidden className="size-5 animate-spin text-muted-foreground" />
        )}
      </div>
    </div>
  );
}

function DocRow({
  badge,
  file,
  pages,
  lang,
  onFiles,
}: {
  badge: string;
  file: File;
  pages: number;
  lang: Lang;
  onFiles: (files: File[]) => void;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2">
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold">{badge}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{file.name}</p>
        <p className="text-[11px] text-muted-foreground tabular-nums">{t.pagesCount(pages)}</p>
      </div>
      <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
    </div>
  );
}
