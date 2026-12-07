import { cn } from "cn";
import { memo, useCallback, useId, useMemo, useReducer, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, RotateCcwIcon, RotateCwIcon, RotateCwBoldIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { PageThumbnail, type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, normalizeRotation, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { planStep } from "~/lib/plan";
import { PageRangeField } from "~/components/page-range-field";
import { isWrong, type PageChoice, pageList, quickRange, rangeMessage, readRange, startRange, wholeRange } from "~/lib/page-choice";
import { changeTurns, isTurned, rotatePdf, startTurns, type TurnNotice } from "./logic";

type Texts = Messages["tools"]["pdf-rotate"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Result = { turns: number[]; file?: File };
type Outcome = { text: string; wrong: boolean };

function describe(t: Texts, notice: TurnNotice | null) {
  if (!notice) return "";
  if (notice.kind === "page") return t.turned(notice.page + 1, notice.rotation);
  return notice.by < 0 ? t.turnedLeft(notice.count) : t.turnedRight(notice.count);
}

function outcome(t: Texts, locale: string, count: number, choice: PageChoice, shown: Result | null, rotated: number): Outcome | null {
  if (choice.problem) return { text: rangeMessage(t.range, choice.problem, count), wrong: isWrong(choice.problem) };
  if (shown?.file) return { text: t.done(t.pages(count), formatBytes(shown.file.size, locale)), wrong: false };
  if (shown) return { text: t.failed, wrong: true };
  if (rotated > 0) return { text: t.will(rotated), wrong: false };
  return null;
}

export default function PdfRotate({ lang }: { lang: Lang }) {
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
  if (state.status === "ready") return <Rotator lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function Rotator({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-rotate"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const order = useMemo(() => pageList(count), [count]);
  const [state, dispatch] = useReducer(changeTurns, count, startTurns);
  const [range, setRange] = useState(() => startRange(planStep("pdf-rotate")?.pages, count));
  const [result, setResult] = useState<Result | null>(null);
  const { turns } = state;
  const rotated = turns.filter(isTurned).length;
  const choice = readRange(range, count);
  const shown = result?.turns === turns ? result : null;
  const note = outcome(t, locale, count, choice, shown, rotated);
  const output = shown?.file;
  const turnPage = useCallback((page: number) => dispatch({ type: "page", page }), []);
  const meta = [t.pages(count), formatBytes(file.size, locale), rotated > 0 && t.rotated(rotated)].filter(Boolean).join(" · ");

  async function download() {
    try {
      const bytes = await rotatePdf(data, turns);
      const turned = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(turned, turned.name);
      setResult({ turns, file: turned });
    } catch {
      setResult({ turns });
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <p aria-live="polite" className="sr-only">
          {describe(t, state.notice)}
        </p>
        <CanvasPageGrid aria-label={t.list}>
          {order.map((page) => (
            <RotateCell key={page} pages={pages} page={page} turn={turns[page]} label={`${t.rotate}: ${t.page(page + 1)}`} onTurn={turnPage} />
          ))}
        </CanvasPageGrid>
      </Canvas>
      <Panel aria-label={texts.name}>
        {count > 1 && (
          <PageRangeField
            texts={t.range}
            value={range}
            invalid={isWrong(choice.problem)}
            describedBy={`${id}-note`}
            quick={[
              { label: t.range.quick.all, text: wholeRange(count) },
              { label: t.range.quick.odd, text: quickRange("odd", count) },
              { label: t.range.quick.even, text: quickRange("even", count) },
            ]}
            onChange={setRange}
          />
        )}
        <PanelGroup label={t.rotate} labelId={`${id}-turn`}>
          <div role="group" aria-labelledby={`${id}-turn`} className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={choice.pages.length === 0} onClick={() => dispatch({ type: "pages", pages: choice.pages, by: -90 })}>
              <RotateCcwIcon />
              {t.left}
            </Button>
            <Button variant="outline" disabled={choice.pages.length === 0} onClick={() => dispatch({ type: "pages", pages: choice.pages, by: 90 })}>
              <RotateCwIcon />
              {t.right}
            </Button>
          </div>
        </PanelGroup>
        <PanelResult>
          <p
            id={`${id}-note`}
            aria-live="polite"
            className={cn("min-h-5 text-sm text-pretty tabular-nums", note?.wrong ? "text-destructive" : "text-muted-foreground")}
          >
            {note ? note.text : <Hint t={t} />}
          </p>
          <MainButton size="lg" className="w-full" disabled={rotated === 0} onClick={download}>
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
      <span className="pointer-coarse:hidden">{t.clickHint}</span>
      <span className="hidden pointer-coarse:inline">{t.tapHint}</span>
    </>
  );
}

const RotateCell = memo(function RotateCell({
  pages,
  page,
  turn,
  label,
  onTurn,
}: {
  pages: PdfPages;
  page: number;
  turn: number;
  label: string;
  onTurn: (page: number) => void;
}) {
  const angle = normalizeRotation(turn);
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        onClick={() => onTurn(page)}
        className="group grid w-full gap-1.5 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="relative block transition-transform duration-200 group-hover:-translate-y-0.5">
          <PageThumbnail
            pages={pages}
            index={page}
            rotation={turn}
            className="[&>div]:transition-transform [&>div]:duration-300 [&>div]:ease-out motion-reduce:[&>div]:transition-none"
          />
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-foreground text-background opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:hidden"
          >
            <RotateCwBoldIcon className="size-3.5" />
          </span>
        </span>
        <span className="text-center text-[13px] text-muted-foreground tabular-nums">{angle === 0 ? page + 1 : `${page + 1} · ${angle}°`}</span>
      </button>
    </li>
  );
});
