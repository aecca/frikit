import { useShortcut } from "@ui-sdk/react/shortcuts";
import { cn } from "cn";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  memo,
  type MouseEvent,
  type Ref,
  type RefObject,
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { FileDrop } from "~/components/file-drop";
import {
  ArrowDownIcon,
  ArrowLeftRightIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FileTextIcon,
  LoaderCircleIcon,
} from "~/components/icons";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import { handOff, takeFiles } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { renderPage } from "~/lib/pdf";
import { toolById, toolHref } from "~/lib/registry";
import { readPage, type SourcePage } from "./extract";
import type { Box } from "./layout";
import type { Change, ChangeKind, Comparison } from "./logic";
import { blend, type Pixels, type Tints } from "./overlay";
import { follow, type Side } from "./sync";
import type { Reply, Request } from "./worker";

export type Count = (value: number) => string;

export type Tally = Record<ChangeKind, number>;

type Pair = { left: File | null; right: File | null };
type Mode = "changes" | "overlay";
type Progress =
  | { step: "reading"; done: number; total: number }
  | { step: "comparing" }
  | { step: "ready"; comparison: Comparison }
  | { step: "failed" };
type Tone = "removed" | "added" | "moved";
type Mark = { box: Box; change: number; tone: Tone };
type Marks = Record<Side, Map<number, Mark[]>>;
type Handle = { show: (index: number, origin?: Side, instant?: boolean) => void };
type Hold = { side: Side | "both"; until: number };
type PagePair = { a: number; b: number };

const sides = ["a", "b"] as const;
const badges: Record<Side, string> = { a: "A", b: "B" };
const reading = 0.3;
const lanes = 4;
const tints: Tints = { onlyA: [214, 40, 40], onlyB: [21, 146, 84], both: [150, 150, 150] };
const fills: Record<Tone, string> = {
  removed: "bg-destructive/20 ring-destructive/45",
  added: "bg-success/20 ring-success/45",
  moved: "bg-chart-1/20 ring-chart-1/45",
};
const strong: Record<Tone, string> = {
  removed: "bg-destructive/35 ring-2 ring-destructive",
  added: "bg-success/35 ring-2 ring-success",
  moved: "bg-chart-1/35 ring-2 ring-chart-1",
};
const carets: Record<Tone, string> = { removed: "bg-destructive", added: "bg-success", moved: "bg-chart-1" };
const dots: Record<ChangeKind, string> = {
  insert: "bg-success",
  delete: "bg-destructive",
  replace: "bg-brand",
  move: "bg-chart-1",
};
const nodes = new WeakMap<HTMLElement, NodeListOf<HTMLElement>>();

function other(side: Side): Side {
  return side === "a" ? "b" : "a";
}

function pageNodes(scroller: HTMLElement) {
  let found = nodes.get(scroller);
  if (!found || found.length === 0) {
    found = scroller.querySelectorAll<HTMLElement>("[data-page]");
    nodes.set(scroller, found);
  }
  return found;
}

function positionOf(scroller: HTMLElement) {
  const pages = pageNodes(scroller);
  if (pages.length === 0) return 0;
  const line = scroller.scrollTop + scroller.clientHeight * reading;
  let low = 0;
  let high = pages.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (pages[middle].offsetTop <= line) low = middle;
    else high = middle - 1;
  }
  const page = pages[low];
  const share = (line - page.offsetTop) / (page.offsetHeight || 1);
  return low + Math.min(Math.max(share, 0), 0.999);
}

function offsetFor(scroller: HTMLElement, position: number) {
  const pages = pageNodes(scroller);
  if (pages.length === 0) return 0;
  const index = Math.min(Math.max(Math.floor(position), 0), pages.length - 1);
  const page = pages[index];
  return page.offsetTop + (position - index) * page.offsetHeight - scroller.clientHeight * reading;
}

function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function toneOf(change: Change, side: Side): Tone {
  if (change.kind === "move") return "moved";
  if (side === "a") return change.kind === "insert" ? "added" : "removed";
  return change.kind === "delete" ? "removed" : "added";
}

function marksOf(changes: Change[]): Marks {
  const marks: Marks = { a: new Map(), b: new Map() };
  changes.forEach((change, index) => {
    for (const side of sides) {
      for (const box of side === "a" ? change.left : change.right) {
        const list = marks[side].get(box.page) ?? [];
        list.push({ box, change: index, tone: toneOf(change, side) });
        marks[side].set(box.page, list);
      }
    }
  });
  return marks;
}

function tallyOf(changes: Change[]) {
  const tally: Tally = { insert: 0, delete: 0, replace: 0, move: 0 };
  let added = 0;
  let removed = 0;
  for (const change of changes) {
    tally[change.kind]++;
    if (change.kind === "move") continue;
    added += change.addedWords;
    removed += change.removedWords;
  }
  return { tally, added, removed };
}

function pageOf(change: Change, side: Side) {
  const box = (side === "a" ? change.left : change.right)[0];
  return box ? box.page + 1 : null;
}

function tail(text: string, limit = 40) {
  if (text.length <= limit) return text;
  const cut = text.slice(text.length - limit);
  const space = cut.indexOf(" ");
  return `…${space >= 0 && space < cut.length - 2 ? cut.slice(space + 1) : cut}`;
}

function head(text: string, limit = 40) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return `${space > 1 ? cut.slice(0, space) : cut}…`;
}

function pixelsOf(canvas: HTMLCanvasElement): Pixels | null {
  const context = canvas.getContext("2d");
  if (!context || canvas.width === 0 || canvas.height === 0) return null;
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  return { data: image.data, width: image.width, height: image.height };
}

async function readDocument(document: PDFDocumentProxy, sizes: PdfPages["sizes"], alive: () => boolean, tick: () => void) {
  const pages: SourcePage[] = sizes.map((size) => ({ width: size.width, height: size.height, items: [] }));
  let next = 0;
  async function lane() {
    while (next < pages.length && alive()) {
      const index = next++;
      pages[index] = await readPage(document, index).catch(() => pages[index]);
      tick();
    }
  }
  await Promise.all(Array.from({ length: lanes }, lane));
  return pages;
}

function useComparison(left: PdfPages, right: PdfPages) {
  const total = left.sizes.length + right.sizes.length;
  const [progress, setProgress] = useState<Progress>({ step: "reading", done: 0, total });

  useEffect(() => {
    let alive = true;
    let worker: Worker | null = null;
    let done = 0;
    let frame = 0;
    const tick = () => {
      done++;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (alive) setProgress({ step: "reading", done, total });
      });
    };

    async function run() {
      const [a, b] = await Promise.all([
        readDocument(left.document, left.sizes, () => alive, tick),
        readDocument(right.document, right.sizes, () => alive, tick),
      ]);
      if (!alive) return;
      cancelAnimationFrame(frame);
      setProgress({ step: "comparing" });
      const created = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker = created;
      created.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
        created.terminate();
        if (alive) setProgress("comparison" in data ? { step: "ready", comparison: data.comparison } : { step: "failed" });
      });
      created.addEventListener("error", () => {
        created.terminate();
        if (alive) setProgress({ step: "failed" });
      });
      created.postMessage({ left: a, right: b } satisfies Request);
    }

    run().catch(() => {
      if (alive) setProgress({ step: "failed" });
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      worker?.terminate();
    };
  }, [left, right, total]);

  return progress;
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
      <WorkspaceEmpty className="w-full max-w-5xl justify-center gap-6">
        <div className="grid gap-4 md:grid-cols-2">
          <SlotCard lang={lang} badge="A" title={t.originalLabel} file={pair.left} sample={!pair.right} onFiles={(files) => setSlot("left", files)} />
          <SlotCard lang={lang} badge="B" title={t.revisedLabel} file={pair.right} onFiles={(files) => setSlot("right", files)} />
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
  sample = false,
  onFiles,
}: {
  lang: Lang;
  badge: string;
  title: string;
  file: File | null;
  sample?: boolean;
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
        <FileDrop lang={lang} kind="pdf" multiple sample={sample} onFiles={onFiles} />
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
      <WorkspaceEmpty className="w-full max-w-5xl gap-4">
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
        <p>{t.opening}</p>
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
  const locale = useNumberLocale(lang);
  const number: Count = (value) => formatNumber(value, locale, 0);
  const id = useId();
  const progress = useComparison(leftPages, rightPages);
  const comparison = progress.step === "ready" ? progress.comparison : null;
  const readable = comparison !== null && comparison.left.words > 0 && comparison.right.words > 0;
  const changes = useMemo(() => (comparison && readable ? comparison.changes : []), [comparison, readable]);
  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode: Mode = chosen ?? (comparison && !readable ? "overlay" : "changes");
  const [current, setCurrent] = useState<number | null>(null);
  const [side, setSide] = useState<Side>("a");
  const [pages, setPages] = useState<PagePair>({ a: 0, b: 0 });
  const view = useRef<Handle>(null);
  const total = changes.length;
  const canPrevious = current !== null && current > 0;
  const canNext = total > 0 && (current === null || current < total - 1);

  function pick(index: number, origin?: Side) {
    setCurrent(index);
    view.current?.show(index, origin);
  }

  function previous() {
    if (current !== null && current > 0) pick(current - 1);
  }

  function next() {
    if (canNext) pick(current === null ? 0 : current + 1);
  }

  useShortcut("j", next, { allowInInput: false, when: () => mode === "changes" && canNext });
  useShortcut("k", previous, { allowInInput: false, when: () => mode === "changes" && canPrevious });

  function chooseMode(value: Mode) {
    const change = current === null ? undefined : changes[current];
    if (value === "overlay" && change) {
      setPages((old) => ({ a: change.left[0]?.page ?? old.a, b: change.right[0]?.page ?? old.b }));
    }
    setChosen(value);
  }

  const selected = current === null ? undefined : changes[current];
  const { tally } = tallyOf(changes);
  let title = t.comparing;
  let meta: string | undefined;
  if (progress.step === "reading") title = t.reading(progress.done, progress.total, number);
  else if (progress.step === "failed") title = t.failed;
  else if (comparison && !readable) title = t.noTextTitle;
  else if (comparison && selected && current !== null) {
    title = t.changeOf(current + 1, total, number);
    meta = `${t.kinds[selected.kind]} · ${t.where(pageOf(selected, "a"), pageOf(selected, "b"), number)}`;
  } else if (comparison) {
    title = total > 0 ? t.changes(total, number) : t.same;
    meta = total > 0 ? t.tally(tally, number) : undefined;
  }

  return (
    <Workspace>
      <Canvas aria-label={t.workspaceLabel} className="@container/canvas">
        {mode === "changes" ? (
          <>
            <CanvasBar title={title} meta={meta}>
              <SegmentedControl
                aria-label={t.shownDocument}
                value={side}
                onValueChange={setSide}
                options={[
                  { value: "a", label: "A" },
                  { value: "b", label: "B" },
                ]}
                className="@xl/canvas:hidden"
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.previousChange}
                aria-keyshortcuts="K"
                title={t.previousChange}
                disabled={!canPrevious}
                onClick={previous}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.nextChange}
                aria-keyshortcuts="J"
                title={t.nextChange}
                disabled={!canNext}
                onClick={next}
              >
                <ArrowDownIcon />
              </Button>
            </CanvasBar>
            <ChangesView
              ref={view}
              leftFile={leftFile}
              rightFile={rightFile}
              leftPages={leftPages}
              rightPages={rightPages}
              anchors={comparison?.anchors}
              changes={changes}
              current={current}
              side={side}
              number={number}
              onPick={pick}
            />
          </>
        ) : (
          <OverlayView leftPages={leftPages} rightPages={rightPages} pages={pages} onPages={setPages} number={number} />
        )}
      </Canvas>

      <Panel aria-label={t.panelLabel}>
        <PanelGroup label={t.viewMode} labelId={`${id}-view`}>
          <SegmentedControl
            aria-labelledby={`${id}-view`}
            value={mode}
            onValueChange={chooseMode}
            options={[
              { value: "changes", label: t.views.changes },
              { value: "overlay", label: t.views.overlay },
            ]}
          />
        </PanelGroup>

        {mode === "overlay" && (
          <PagePicker leftPages={leftPages} rightPages={rightPages} pages={pages} onPages={setPages} number={number} />
        )}

        <PanelGroup label={t.documents}>
          <div className="grid gap-2">
            <DocRow badge="A" file={leftFile} pages={leftPages.sizes.length} lang={lang} number={number} onFiles={onLeft} />
            <DocRow badge="B" file={rightFile} pages={rightPages.sizes.length} lang={lang} number={number} onFiles={onRight} />
            <Button variant="outline" size="sm" onClick={onSwap} className="w-full gap-1.5">
              <ArrowLeftRightIcon className="size-3.5" />
              {t.swap}
            </Button>
          </div>
        </PanelGroup>

        <PanelResult>
          <Summary
            lang={lang}
            progress={progress}
            changes={changes}
            leftFile={leftFile}
            rightFile={rightFile}
            number={number}
          />
          {mode === "changes" && total > 0 && <ChangeList changes={changes} current={current} number={number} onPick={pick} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function ChangesView({
  ref,
  leftFile,
  rightFile,
  leftPages,
  rightPages,
  anchors,
  changes,
  current,
  side,
  number,
  onPick,
}: {
  ref: Ref<Handle>;
  leftFile: File;
  rightFile: File;
  leftPages: PdfPages;
  rightPages: PdfPages;
  anchors: number[] | undefined;
  changes: Change[];
  current: number | null;
  side: Side;
  number: Count;
  onPick: (index: number, origin: Side) => void;
}) {
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const hold = useRef<Hold | null>(null);
  const positions = useRef<Record<Side, number>>({ a: 0, b: 0 });
  const marks = useMemo(() => marksOf(changes), [changes]);
  const scroller = (which: Side) => (which === "a" ? left : right).current;
  const count = (which: Side) => (which === "a" ? leftPages : rightPages).sizes.length;

  function align(from: Side) {
    const source = scroller(from);
    const target = scroller(other(from));
    if (!anchors || !source || !target || target.clientHeight === 0) return;
    const position = follow(anchors, positionOf(source), from, count(other(from)) - 0.001);
    hold.current = { side: from, until: performance.now() + 150 };
    target.scrollTop = offsetFor(target, position);
  }

  function scrolled(from: Side) {
    const source = scroller(from);
    if (source && source.clientHeight > 0) positions.current[from] = positionOf(source);
    const held = hold.current;
    if (held && performance.now() < held.until && held.side !== from) return;
    align(from);
  }

  function show(index: number, origin?: Side, instant = false) {
    const change = changes[index];
    if (!change) return;
    hold.current = { side: "both", until: performance.now() + (instant ? 120 : 900) };
    for (const which of sides) {
      if (which === origin) continue;
      const element = scroller(which);
      const box = (which === "a" ? change.left : change.right)[0];
      if (!element || !box || element.clientHeight === 0) continue;
      const page = pageNodes(element)[box.page];
      if (!page) continue;
      const top = page.offsetTop + box.y * page.offsetHeight - element.clientHeight * reading;
      element.scrollTo({ top: Math.max(0, top), behavior: instant || reduced() ? "instant" : "smooth" });
    }
  }

  useImperativeHandle(ref, () => ({ show }));

  const reveal = useEffectEvent(() => {
    if (current !== null) show(current, undefined, true);
  });

  useLayoutEffect(() => reveal(), []);

  const catchUp = useEffectEvent((shown: Side) => {
    const target = scroller(shown);
    if (!target || target.clientHeight === 0 || scroller(other(shown))?.clientHeight) return;
    const from = other(shown);
    const position = anchors ? follow(anchors, positions.current[from], from, count(shown) - 0.001) : positions.current[shown];
    hold.current = { side: "both", until: performance.now() + 120 };
    target.scrollTop = offsetFor(target, position);
  });

  useLayoutEffect(() => catchUp(side), [side]);

  function clicked(from: Side, event: MouseEvent<HTMLDivElement>) {
    const mark = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-change]") : null;
    if (mark) onPick(Number(mark.dataset.change), from);
  }

  return (
    <div className="grid min-h-0 flex-1 items-start gap-4 @xl/canvas:grid-cols-2">
      {sides.map((which) => (
        <Column
          key={which}
          badge={badges[which]}
          file={which === "a" ? leftFile : rightFile}
          pages={which === "a" ? leftPages : rightPages}
          marks={marks[which]}
          current={current}
          scroller={which === "a" ? left : right}
          hidden={which !== side}
          number={number}
          onScroll={() => scrolled(which)}
          onClick={(event) => clicked(which, event)}
        />
      ))}
    </div>
  );
}

function Column({
  badge,
  file,
  pages,
  marks,
  current,
  scroller,
  hidden,
  number,
  onScroll,
  onClick,
}: {
  badge: string;
  file: File;
  pages: PdfPages;
  marks: Map<number, Mark[]>;
  current: number | null;
  scroller: RefObject<HTMLDivElement | null>;
  hidden: boolean;
  number: Count;
  onScroll: () => void;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className={cn("grid min-w-0 gap-2", hidden && "hidden @xl/canvas:grid")}>
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="grid size-5 shrink-0 place-items-center rounded bg-card font-semibold text-foreground ring-1 ring-border">
          {badge}
        </span>
        <span className="w-0 flex-1 truncate">{file.name}</span>
        <PageIndicator scroller={scroller} total={pages.sizes.length} number={number} />
      </div>
      <div
        ref={scroller}
        role="region"
        aria-label={`${badge} · ${file.name}`}
        tabIndex={0}
        onScroll={onScroll}
        onClick={onClick}
        className="relative h-[calc(var(--stage-h)-2.25rem)] overflow-y-auto overscroll-contain rounded-md outline-none [scrollbar-width:thin] focus-visible:ring-3 focus-visible:ring-ring/20"
      >
        <div className="grid gap-3 p-px">
          {pages.sizes.map((_, index) => {
            const list = marks.get(index);
            const active = current !== null && list?.some((mark) => mark.change === current) ? current : null;
            return <PageView key={index} pages={pages} index={index} marks={list} active={active} />;
          })}
        </div>
      </div>
    </div>
  );
}

function PageIndicator({ scroller, total, number }: { scroller: RefObject<HTMLDivElement | null>; total: number; number: Count }) {
  const t = useMessages().tools["pdf-compare"].ui;
  const [page, setPage] = useState(1);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (element.clientHeight > 0) setPage(Math.min(total, Math.floor(positionOf(element)) + 1));
      });
    };
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      element.removeEventListener("scroll", update);
      cancelAnimationFrame(frame);
    };
  }, [scroller, total]);

  return <span className="shrink-0 tabular-nums">{t.pageOf(page, total, number)}</span>;
}

const PageView = memo(function PageView({
  pages,
  index,
  marks,
  active,
}: {
  pages: PdfPages;
  index: number;
  marks: Mark[] | undefined;
  active: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return pages.watch(element, index, setUrl);
  }, [pages, index]);

  const { width, height } = pages.sizes[index];

  return (
    <div
      ref={ref}
      data-page={index}
      className="relative overflow-hidden rounded-xs bg-white shadow-xs ring-1 ring-foreground/10"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {url && <img src={url} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full" />}
      {marks?.map((mark, at) => <MarkView key={at} mark={mark} active={mark.change === active} />)}
    </div>
  );
});

function MarkView({ mark, active }: { mark: Mark; active: boolean }) {
  const { box, tone } = mark;
  const caret = box.w === 0;
  return (
    <span
      data-change={mark.change}
      className={cn(
        "absolute cursor-pointer rounded-[2px]",
        caret
          ? cn("-translate-x-1/2", carets[tone], active ? "w-1" : "w-0.5")
          : cn("mix-blend-multiply", active ? strong[tone] : cn("ring-1", fills[tone])),
      )}
      style={{
        left: `${box.x * 100}%`,
        top: `${(box.y - box.h * 0.15) * 100}%`,
        width: caret ? undefined : `${box.w * 100}%`,
        height: `${box.h * 130}%`,
      }}
    />
  );
}

function OverlayView({
  leftPages,
  rightPages,
  pages,
  onPages,
  number,
}: {
  leftPages: PdfPages;
  rightPages: PdfPages;
  pages: PagePair;
  onPages: (pages: PagePair) => void;
  number: Count;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const holder = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLCanvasElement>(null);
  const [result, setResult] = useState<{ a: number; b: number; failed: boolean; differing: number } | null>(null);
  const lastA = leftPages.sizes.length - 1;
  const lastB = rightPages.sizes.length - 1;

  useEffect(() => {
    let alive = true;
    const sizeA = leftPages.sizes[pages.a];
    const sizeB = rightPages.sizes[pages.b];
    if (!sizeA || !sizeB) return;
    const available = holder.current?.clientWidth || 800;
    const width = Math.min(1600, Math.round(available * Math.min(2, window.devicePixelRatio || 1)));
    const scale = width / Math.max(sizeA.width, sizeB.width);
    Promise.all([renderPage(leftPages.document, pages.a + 1, { scale }), renderPage(rightPages.document, pages.b + 1, { scale })])
      .then(([first, second]) => {
        if (!alive) return;
        const merged = blend(pixelsOf(first), pixelsOf(second), tints);
        for (const canvas of [first, second]) {
          canvas.width = 0;
          canvas.height = 0;
        }
        const canvas = target.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        canvas.width = merged.pixels.width;
        canvas.height = merged.pixels.height;
        const image = context.createImageData(merged.pixels.width, merged.pixels.height);
        image.data.set(merged.pixels.data);
        context.putImageData(image, 0, 0);
        setResult({ a: pages.a, b: pages.b, failed: false, differing: merged.differing });
      })
      .catch(() => {
        if (alive) setResult({ a: pages.a, b: pages.b, failed: true, differing: 0 });
      });
    return () => {
      alive = false;
    };
  }, [leftPages, rightPages, pages.a, pages.b]);

  const settled = result && result.a === pages.a && result.b === pages.b ? result : null;
  const meta = !settled ? t.rendering : settled.failed ? t.renderFailed : settled.differing === 0 ? t.overlaySame : t.overlayDifferent;

  return (
    <>
      <CanvasBar title={t.overlayTitle(pages.a + 1, pages.b + 1, number)} meta={meta}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.previousPages}
          title={t.previousPages}
          disabled={pages.a === 0 && pages.b === 0}
          onClick={() => onPages({ a: Math.max(0, pages.a - 1), b: Math.max(0, pages.b - 1) })}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.nextPages}
          title={t.nextPages}
          disabled={pages.a >= lastA && pages.b >= lastB}
          onClick={() => onPages({ a: Math.min(lastA, pages.a + 1), b: Math.min(lastB, pages.b + 1) })}
        >
          <ChevronRightIcon />
        </Button>
      </CanvasBar>
      <div ref={holder} className="relative h-(--stage-h) overflow-y-auto overscroll-contain rounded-md [scrollbar-width:thin]">
        <canvas
          ref={target}
          role="img"
          aria-label={t.overlayTitle(pages.a + 1, pages.b + 1, number)}
          className={cn(
            "block h-auto w-full rounded-xs bg-white shadow-xs ring-1 ring-foreground/10 transition-opacity",
            !settled && "opacity-50",
          )}
        />
        {!settled && (
          <LoaderCircleIcon aria-hidden className="absolute top-24 left-1/2 size-6 -translate-x-1/2 animate-spin text-muted-foreground" />
        )}
      </div>
    </>
  );
}

function PagePicker({
  leftPages,
  rightPages,
  pages,
  onPages,
  number,
}: {
  leftPages: PdfPages;
  rightPages: PdfPages;
  pages: PagePair;
  onPages: (pages: PagePair) => void;
  number: Count;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.overlayPages}>
      <div className="grid grid-cols-2 gap-2">
        <PageSelect
          id={`${id}-a`}
          label={t.pageOfA}
          count={leftPages.sizes.length}
          value={pages.a}
          number={number}
          onChange={(a) => onPages({ ...pages, a })}
        />
        <PageSelect
          id={`${id}-b`}
          label={t.pageOfB}
          count={rightPages.sizes.length}
          value={pages.b}
          number={number}
          onChange={(b) => onPages({ ...pages, b })}
        />
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(
          [
            ["onlyA", tints.onlyA],
            ["onlyB", tints.onlyB],
            ["both", tints.both],
          ] as const
        ).map(([key, tint]) => (
          <li key={key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-xs" style={{ backgroundColor: `rgb(${tint.join(" ")})` }} />
            {t.legend[key]}
          </li>
        ))}
      </ul>
      <p className="text-xs text-pretty text-muted-foreground">{t.overlayHint}</p>
    </PanelGroup>
  );
}

function PageSelect({
  id,
  label,
  count,
  value,
  number,
  onChange,
}: {
  id: string;
  label: string;
  count: number;
  value: number;
  number: Count;
  onChange: (value: number) => void;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const items = useMemo(
    () => Array.from({ length: count }, (_, index) => ({ value: String(index), label: t.pagePick(index + 1, number) })),
    [count, t, number],
  );
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <Select items={items} value={String(value)} onValueChange={(next) => next !== null && onChange(Number(next))}>
        <SelectTrigger id={id} size="sm" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Summary({
  lang,
  progress,
  changes,
  leftFile,
  rightFile,
  number,
}: {
  lang: Lang;
  progress: Progress;
  changes: Change[];
  leftFile: File;
  rightFile: File;
  number: Count;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const navigate = useNavigate();

  if (progress.step === "reading" || progress.step === "comparing") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {progress.step === "reading" ? t.reading(progress.done, progress.total, number) : t.comparing}
      </p>
    );
  }

  if (progress.step === "failed") {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t.failed}
      </p>
    );
  }

  const { comparison } = progress;
  const missing = sides.filter((side) => (side === "a" ? comparison.left : comparison.right).words === 0);

  if (missing.length > 0) {
    return (
      <div aria-live="polite" className="grid gap-2">
        <p className="text-sm font-medium">{missing.length === 2 ? t.noTextBoth : t.noTextOne(badges[missing[0]])}</p>
        <p className="text-xs text-pretty text-muted-foreground">{t.noTextHint(missing.length === 2)}</p>
        <div className="flex flex-wrap gap-2">
          {missing.map((side) => (
            <Button
              key={side}
              variant="outline"
              size="sm"
              onClick={() => {
                handOff([side === "a" ? leftFile : rightFile]);
                void navigate(toolHref(toolById("pdf-ocr"), lang), { viewTransition: true });
              }}
            >
              {t.ocr(badges[side])}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  const { tally, added, removed } = tallyOf(changes);
  const textless = sides
    .filter((side) => (side === "a" ? comparison.left : comparison.right).textless.length > 0)
    .map((side) => t.textlessPages(badges[side], (side === "a" ? comparison.left : comparison.right).textless.map((page) => page + 1), number));
  const notes = [
    comparison.left.repeated || comparison.right.repeated ? t.repeated : null,
    textless.length > 0 ? t.textless(textless.join("; ")) : null,
    comparison.rough ? t.rough : null,
  ].filter((note) => note !== null);

  return (
    <div className="grid gap-3">
      <div aria-live="polite" className="grid gap-1">
        {changes.length === 0 ? (
          <>
            <p className="text-sm font-medium text-success">{t.same}</p>
            <p className="text-xs text-pretty text-muted-foreground">{t.sameHint}</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium">{t.changes(changes.length, number)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{t.tally(tally, number)}</p>
            {added + removed > 0 && <p className="text-xs text-muted-foreground tabular-nums">{t.words(added, removed, number)}</p>}
          </>
        )}
      </div>
      {notes.length > 0 && (
        <ul className="grid gap-1.5 text-xs text-pretty text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ChangeList({
  changes,
  current,
  number,
  onPick,
}: {
  changes: Change[];
  current: number | null;
  number: Count;
  onPick: (index: number) => void;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const element = list.current;
    if (current === null || !element || element.scrollHeight <= element.clientHeight) return;
    const item = element.querySelector<HTMLElement>(`[data-index="${current}"]`);
    if (!item) return;
    if (item.offsetTop < element.scrollTop) element.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > element.scrollTop + element.clientHeight) {
      element.scrollTop = item.offsetTop + item.offsetHeight - element.clientHeight;
    }
  }, [current]);

  return (
    <ol
      ref={list}
      aria-label={t.list}
      className="relative -mx-2 grid content-start gap-0.5 overscroll-contain [scrollbar-width:thin] @2xl/main:max-h-[max(16rem,calc(100dvh-34rem))] @2xl/main:overflow-y-auto"
    >
      {changes.map((change, index) => {
        const selected = index === current;
        return (
          <li key={index} className="[contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
            <button
              type="button"
              data-index={index}
              aria-current={selected ? "true" : undefined}
              onClick={() => onPick(index)}
              className={cn(
                "grid w-full gap-1 rounded-lg px-2 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/20",
                selected && "bg-muted",
              )}
            >
              <span className="flex items-center justify-between gap-2 text-xs">
                <span className="flex w-0 flex-1 items-center gap-1.5 font-medium">
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dots[change.kind])} />
                  <span className="truncate">
                    {t.kinds[change.kind]}
                    {change.furniture && ` · ${t.edge}`}
                  </span>
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {t.where(pageOf(change, "a"), pageOf(change, "b"), number)}
                </span>
              </span>
              <span className="line-clamp-3 text-[13px] leading-snug wrap-anywhere text-muted-foreground">
                {tail(change.before)}
                {change.kind === "move" ? (
                  <mark className="rounded-xs bg-chart-1/15 text-foreground">{change.added}</mark>
                ) : (
                  <>
                    {change.removed && (
                      <del className="rounded-xs bg-destructive/15 text-destructive decoration-destructive/50">{change.removed}</del>
                    )}
                    {change.removed && change.added && " "}
                    {change.added && <ins className="rounded-xs bg-success/15 text-success no-underline">{change.added}</ins>}
                  </>
                )}
                {head(change.after)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function DocRow({
  badge,
  file,
  pages,
  lang,
  number,
  onFiles,
}: {
  badge: string;
  file: File;
  pages: number;
  lang: Lang;
  number: Count;
  onFiles: (files: File[]) => void;
}) {
  const t = useMessages().tools["pdf-compare"].ui;
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2">
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold">{badge}</span>
      <div className="w-0 flex-1">
        <p className="truncate text-xs font-medium">{file.name}</p>
        <p className="text-[11px] text-muted-foreground tabular-nums">{t.pagesCount(pages, number)}</p>
      </div>
      <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
    </div>
  );
}
