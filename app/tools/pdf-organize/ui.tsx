import { useShortcut } from "@ui-sdk/react/shortcuts";
import { cn } from "cn";
import {
  type KeyboardEvent,
  memo,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useId,
  useLayoutEffect,
  useReducer,
  useState,
} from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DownloadIcon,
  ListRestartIcon,
  Redo2Icon,
  RotateCcwIcon,
  RotateCwIcon,
  Trash2Icon,
  Undo2Icon,
  CheckBoldIcon,
} from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { PageThumbnail, type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Tip } from "~/components/ui/tooltip";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { pageList } from "~/lib/page-choice";
import { type Ghost, useDragPages } from "./drag";
import { changePlan, isOriginal, organizePdf, type PagePlan, type PlanChange, type PlanNotice, type PlanState, startPlan } from "./logic";

type Texts = Messages["tools"]["pdf-organize"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Quick = "all" | "none" | "odd" | "even";
type Result = { plan: PagePlan[]; file?: File };
type Outcome = { text: string; wrong: boolean };

const quicks: Quick[] = ["all", "none", "odd", "even"];
const shortcuts = "Alt+ArrowLeft Alt+ArrowRight Delete";
const turning = "[&>div]:transition-transform [&>div]:duration-300 [&>div]:ease-out motion-reduce:[&>div]:transition-none";

function describe(t: Texts, notice: PlanNotice | null) {
  if (!notice) return "";
  if (notice.kind === "moved") {
    const [first] = notice.pages;
    return notice.pages.length === 1
      ? t.moved(first + 1, notice.position + 1, notice.total)
      : t.movedMany(notice.pages.length, notice.position + 1, notice.total);
  }
  if (notice.kind === "removed") return notice.pages.length === 1 ? t.removed(notice.pages[0] + 1) : t.removedMany(notice.pages.length);
  if (notice.kind === "turned") return notice.pages.length === 1 ? t.turned(notice.pages[0] + 1, notice.rotation) : t.turnedMany(notice.pages.length);
  return t[notice.kind];
}

function outcome(t: Texts, locale: string, shown: Result | null, changed: boolean, kept: number): Outcome | null {
  if (shown?.file) return { text: t.done(t.pages(shown.plan.length), formatBytes(shown.file.size, locale)), wrong: false };
  if (shown) return { text: t.failed, wrong: true };
  if (changed) return { text: t.will(t.pages(kept)), wrong: false };
  return null;
}

function pick(quick: Quick, plan: readonly PagePlan[]) {
  if (quick === "none") return [];
  const pages = plan.map((item) => item.index);
  if (quick === "all") return pages;
  const remainder = quick === "odd" ? 0 : 1;
  return pages.filter((page) => page % 2 === remainder);
}

function commandChange(key: string, shift: boolean, count: number): PlanChange | null {
  if (key === "z") return { type: shift ? "redo" : "undo" };
  if (key === "y") return { type: "redo" };
  if (key === "a") return { type: "choose", pages: pageList(count) };
  return null;
}

function keyChange(event: KeyboardEvent, page: number, count: number): PlanChange | null {
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) return commandChange(key, event.shiftKey, count);
  if (event.altKey && key === "arrowleft") return { type: "shift", by: -1, page };
  if (event.altKey && key === "arrowright") return { type: "shift", by: 1, page };
  if (key === "delete" || key === "backspace") return { type: "remove", page };
  return null;
}

export default function PdfOrganize({ lang }: { lang: Lang }) {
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
  return <Loader key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Loader({ lang, file, onFiles }: EditorProps) {
  const state = usePdfPages(file, editProblem);
  if (state.status === "ready") return <Organizer lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function Organizer({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-organize"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const [state, dispatch] = useReducer(changePlan, count, startPlan);
  const [result, setResult] = useState<Result | null>(null);
  const { grid, gridRef, ghost, ghostElement, grab, preventMenu, consumeDrop } = useDragPages(dispatch);
  const { plan, focus } = state;
  const changed = !isOriginal(plan, count);
  const shown = result?.plan === plan ? result : null;
  const output = shown?.file;
  const note = outcome(t, locale, shown, changed, plan.length);
  const lifted = new Set(state.lifted?.pages);
  const settled = state.lifted !== null || state.past.length > 0 || state.future.length > 0;
  const meta = [t.pages(count), formatBytes(file.size, locale), plan.length < count && t.deleted(count - plan.length)].filter(Boolean).join(" · ");

  useLayoutEffect(() => {
    if (focus) grid.current?.querySelector<HTMLElement>(`[data-page="${focus.page}"]`)?.focus();
  }, [focus, grid]);

  const select = useCallback(
    (page: number, range: boolean) => {
      if (!consumeDrop()) dispatch({ type: "select", page, range });
    },
    [consumeDrop],
  );

  const press = useCallback(
    (event: KeyboardEvent<HTMLElement>, page: number) => {
      const change = keyChange(event, page, count);
      if (!change) return;
      event.preventDefault();
      dispatch(change);
    },
    [count],
  );

  async function download() {
    try {
      const bytes = await organizePdf(data, plan);
      const organized = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(organized, organized.name);
      setResult({ plan, file: organized });
    } catch {
      setResult({ plan });
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={meta}>
          <HistoryButtons t={t} state={state} onChange={dispatch} />
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <p aria-live="polite" className="sr-only">
          {describe(t, state.notice)}
        </p>
        <CanvasPageGrid ref={gridRef} aria-label={t.list} className={cn(settled && "[&>li]:animate-none")}>
          {plan.map((item) => (
            <PageCell
              key={item.index}
              pages={pages}
              item={item}
              selected={state.selected.has(item.index)}
              lifted={lifted.has(item.index)}
              label={t.page(item.index + 1)}
              onSelect={select}
              onKey={press}
              onGrab={grab}
              onMenu={preventMenu}
            />
          ))}
        </CanvasPageGrid>
        {ghost && (
          <DragGhost
            ref={ghostElement}
            pages={pages}
            ghost={ghost}
            rotation={plan.find((item) => item.index === ghost.page)?.rotation ?? 0}
            count={lifted.size}
          />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <SelectionGroup state={state} onChange={dispatch} />
        {changed && (
          <Button variant="ghost" className="-ml-3.5 w-fit text-muted-foreground" onClick={() => dispatch({ type: "reset" })}>
            <ListRestartIcon />
            {t.reset}
          </Button>
        )}
        <PanelResult>
          <p aria-live="polite" className={cn("min-h-5 text-sm text-pretty tabular-nums", note?.wrong ? "text-destructive" : "text-muted-foreground")}>
            {note ? note.text : <Hint t={t} />}
          </p>
          <MainButton size="lg" className="w-full" disabled={!changed} onClick={download}>
            <DownloadIcon />
            {t.download}
          </MainButton>
          {output && <ContinueWith className="w-full justify-center" files={() => [output]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Hint({ t }: { t: Texts }) {
  return (
    <>
      <span className="pointer-coarse:hidden">{t.dragHint}</span>
      <span className="hidden pointer-coarse:inline">{t.holdHint}</span>
    </>
  );
}

function HistoryButtons({ t, state, onChange }: { t: Texts; state: PlanState; onChange: (change: PlanChange) => void }) {
  const moving = state.lifted !== null;
  const canUndo = !moving && state.past.length > 0;
  const canRedo = !moving && state.future.length > 0;
  useShortcut("mod+z", () => onChange({ type: "undo" }), { allowInInput: false, when: () => canUndo });
  useShortcut("mod+shift+z mod+y", () => onChange({ type: "redo" }), { allowInInput: false, when: () => canRedo });
  return (
    <>
      <Tip label={t.undo} shortcut="mod+z">
        <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={!canUndo} onClick={() => onChange({ type: "undo" })}>
          <Undo2Icon />
        </Button>
      </Tip>
      <Tip label={t.redo} shortcut="mod+shift+z">
        <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={!canRedo} onClick={() => onChange({ type: "redo" })}>
          <Redo2Icon />
        </Button>
      </Tip>
    </>
  );
}

function SelectionGroup({ state, onChange }: { state: PlanState; onChange: (change: PlanChange) => void }) {
  const t = useMessages().tools["pdf-organize"].ui;
  const id = useId();
  const count = state.selected.size;
  const none = count === 0;
  return (
    <PanelGroup label={t.selection} labelId={id} value={t.chosen(count, state.plan.length)}>
      <div className="-mx-2 flex flex-wrap">
        {quicks.map((quick) => (
          <Button
            key={quick}
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => onChange({ type: "choose", pages: pick(quick, state.plan) })}
          >
            {t.quick[quick]}
          </Button>
        ))}
      </div>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        <IconAction label={t.rotateLeft} disabled={none} onClick={() => onChange({ type: "turn", by: -90 })}>
          <RotateCcwIcon />
        </IconAction>
        <IconAction label={t.rotateRight} disabled={none} onClick={() => onChange({ type: "turn", by: 90 })}>
          <RotateCwIcon />
        </IconAction>
        <IconAction label={t.left} disabled={none} onClick={() => onChange({ type: "shift", by: -1 })}>
          <ArrowLeftIcon />
        </IconAction>
        <IconAction label={t.right} disabled={none} onClick={() => onChange({ type: "shift", by: 1 })}>
          <ArrowRightIcon />
        </IconAction>
        <Button variant="outline" className="ml-auto" disabled={none || count === state.plan.length} onClick={() => onChange({ type: "remove" })}>
          <Trash2Icon />
          {t.remove}
        </Button>
      </div>
    </PanelGroup>
  );
}

function IconAction({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="outline" size="icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

function DragGhost({ ref, pages, ghost, rotation, count }: { ref: Ref<HTMLDivElement>; pages: PdfPages; ghost: Ghost; rotation: number; count: number }) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-50"
      style={{ width: ghost.width, translate: `${ghost.left}px ${ghost.top}px` }}
    >
      <PageThumbnail pages={pages} index={ghost.page} rotation={rotation} className="drop-shadow-lg" />
      {count > 1 && (
        <span className="absolute -top-2 -right-2 grid h-6 min-w-6 place-items-center rounded-full bg-foreground px-1.5 text-xs font-semibold text-background tabular-nums">
          {count}
        </span>
      )}
    </div>
  );
}

const PageCell = memo(function PageCell({
  pages,
  item,
  selected,
  lifted,
  label,
  onSelect,
  onKey,
  onGrab,
  onMenu,
}: {
  pages: PdfPages;
  item: PagePlan;
  selected: boolean;
  lifted: boolean;
  label: string;
  onSelect: (page: number, range: boolean) => void;
  onKey: (event: KeyboardEvent<HTMLElement>, page: number) => void;
  onGrab: (event: PointerEvent<HTMLElement>, page: number) => void;
  onMenu: (event: MouseEvent) => void;
}) {
  return (
    <li>
      <button
        type="button"
        data-page={item.index}
        aria-pressed={selected}
        aria-label={label}
        aria-keyshortcuts={shortcuts}
        onClick={(event) => onSelect(item.index, event.shiftKey)}
        onKeyDown={(event) => onKey(event, item.index)}
        onPointerDown={(event) => onGrab(event, item.index)}
        onContextMenu={onMenu}
        className={cn(
          "group grid w-full cursor-grab touch-manipulation gap-1.5 rounded-md outline-offset-4 [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-ring",
          lifted && "opacity-40",
        )}
      >
        <span className="relative block transition-transform duration-200 group-hover:-translate-y-0.5">
          <PageThumbnail pages={pages} index={item.index} rotation={item.rotation} className={turning} />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 rounded-sm ring-foreground transition-shadow duration-200",
              selected ? "ring-2" : "ring-0 group-hover:ring-1 group-hover:ring-foreground/25",
            )}
          />
          {selected && (
            <span className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-foreground text-background">
              <CheckBoldIcon className="size-3.5" />
            </span>
          )}
        </span>
        <span className="text-center text-[13px] text-muted-foreground tabular-nums group-aria-pressed:font-medium group-aria-pressed:text-foreground">
          {item.index + 1}
        </span>
      </button>
    </li>
  );
});
