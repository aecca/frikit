import { cn } from "cn";
import { useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { planStep } from "~/lib/plan";
import { PageStrip } from "~/components/page-strip";
import { PageView } from "~/components/page-view";
import { PageRangeField } from "~/components/page-range-field";
import { isWrong, type PageChoice, rangeMessage, readRange, spanRange, startRange, wholeRange } from "~/lib/page-choice";
import { SpotPicker } from "~/components/spot-picker";
import { addPageNumbers, type Align, numberAnchor, numberGray, numbering, numberSize, type Place } from "./logic";

type Texts = Messages["tools"]["pdf-page-numbers"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type NumberSpot = "top-left" | "top" | "top-right" | "bottom-left" | "bottom" | "bottom-right";
type Format = "number" | "of" | "page";
type Plan = ReturnType<typeof numbering>;
type Result = { count: number; file?: File };
type Outcome = { text: string; wrong: boolean };

const numberSpots: NumberSpot[] = ["top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right"];
const formats: Format[] = ["number", "of", "page"];
const gray = Math.round(numberGray * 255);

const spotPlaces: Record<NumberSpot, { place: Place; align: Align }> = {
  "top-left": { place: "top", align: "left" },
  top: { place: "top", align: "center" },
  "top-right": { place: "top", align: "right" },
  "bottom-left": { place: "bottom", align: "left" },
  bottom: { place: "bottom", align: "center" },
  "bottom-right": { place: "bottom", align: "right" },
};

const anchors: Record<Align, "start" | "middle" | "end"> = { left: "start", center: "middle", right: "end" };

function parseStart(text: string, locale: string) {
  const value = parseNumber(text, locale);
  return value !== null && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

function outcome(t: Texts, locale: string, count: number, result: Result | null, start: number | null, choice: PageChoice, plan: Plan): Outcome {
  if (result?.file) return { text: t.done(result.count, formatBytes(result.file.size, locale)), wrong: false };
  if (result) return { text: t.failed, wrong: true };
  if (start === null) return { text: t.badStart, wrong: true };
  if (choice.problem) return { text: rangeMessage(t.range, choice.problem, count), wrong: isWrong(choice.problem) };
  return { text: t.will(plan.count, start, plan.last), wrong: false };
}

export default function PdfPageNumbers({ lang }: { lang: Lang }) {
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
  if (state.status === "ready") return <Numberer lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function Numberer({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-page-numbers"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const [spot, setSpot] = useState<NumberSpot>("bottom");
  const [format, setFormat] = useState<Format>("number");
  const [startText, setStartText] = useState("1");
  const [range, setRange] = useState(() => startRange(planStep("pdf-page-numbers")?.pages, count));
  const [shown, setShown] = useState(() => readRange(range, count).pages[0] ?? 0);
  const [result, setResult] = useState<Result | null>(null);
  const start = parseStart(startText, locale);
  const choice = readRange(range, count);
  const plan = numbering(choice.pages, start ?? 1);
  const note = outcome(t, locale, count, result, start, choice, plan);
  const number = start === null ? undefined : plan.order.get(shown);
  const output = result?.file;

  async function apply() {
    if (start === null || choice.problem) return;
    try {
      const bytes = await addPageNumbers(data, { ...spotPlaces[spot], start, pages: choice.pages, label: t.labels[format] });
      const numbered = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(numbered, numbered.name);
      setResult({ count: plan.count, file: numbered });
    } catch {
      setResult({ count: plan.count });
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <PageView pages={pages} index={shown} label={t.preview(shown + 1)}>
          {number !== undefined && <NumberMark page={pages.sizes[shown]} spot={spot} text={t.labels[format](number, plan.last)} />}
        </PageView>
        {count > 1 && (
          <PageStrip
            pages={pages}
            index={shown}
            label={t.range.label}
            pageLabel={t.page}
            note={(index) => plan.order.get(index)}
            onSelect={setShown}
          />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <NumberLook
          spot={spot}
          format={format}
          first={start ?? 1}
          last={Math.max(plan.last, start ?? 1)}
          onSpot={(next) => {
            setSpot(next);
            setResult(null);
          }}
          onFormat={(next) => {
            setFormat(next);
            setResult(null);
          }}
        />
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${id}-start`} className="text-sm font-medium">
            {t.start}
          </label>
          <NumberField
            id={`${id}-start`}
            inputMode="numeric"
            value={startText}
            onChange={(next) => {
              setStartText(next);
              setResult(null);
            }}
            aria-invalid={start === null}
            aria-describedby={`${id}-note`}
            className="w-24"
          />
        </div>
        {count > 1 && (
          <PageRangeField
            texts={t.range}
            value={range}
            invalid={isWrong(choice.problem)}
            describedBy={`${id}-note`}
            quick={[
              { label: t.range.quick.all, text: wholeRange(count) },
              { label: t.range.quick.skipFirst, text: spanRange(2, count) },
            ]}
            onChange={(next) => {
              setRange(next);
              setResult(null);
            }}
          />
        )}
        <PanelResult>
          <p
            id={`${id}-note`}
            aria-live="polite"
            className={cn("min-h-5 text-sm text-pretty tabular-nums", note.wrong ? "text-destructive" : "text-muted-foreground")}
          >
            {note.text}
          </p>
          <MainButton size="lg" className="w-full" disabled={start === null || choice.problem !== null} onClick={apply}>
            <DownloadIcon />
            {t.apply}
          </MainButton>
          {output && <ContinueWith className="w-full justify-center" files={() => [output]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function NumberMark({ page, spot, text }: { page: Size; spot: NumberSpot; text: string }) {
  const { place, align } = spotPlaces[spot];
  const anchor = numberAnchor(page, place, align);
  return (
    <svg viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden className="pointer-events-none absolute inset-0 size-full">
      <text
        x={anchor.x}
        y={page.height - anchor.y}
        textAnchor={anchors[align]}
        fontSize={numberSize}
        fontFamily="Helvetica, Arial, sans-serif"
        fill={`rgb(${gray} ${gray} ${gray})`}
        className="whitespace-pre"
      >
        {text}
      </text>
    </svg>
  );
}

function NumberLook({
  spot,
  format,
  first,
  last,
  onSpot,
  onFormat,
}: {
  spot: NumberSpot;
  format: Format;
  first: number;
  last: number;
  onSpot: (spot: NumberSpot) => void;
  onFormat: (format: Format) => void;
}) {
  const t = useMessages().tools["pdf-page-numbers"].ui;
  const id = useId();
  return (
    <>
      <PanelGroup label={t.position} labelId={`${id}-spot`}>
        <SpotPicker spots={numberSpots} value={spot} labels={t.positions} labelledBy={`${id}-spot`} onChange={onSpot} />
      </PanelGroup>
      <PanelGroup label={t.format} labelId={`${id}-format`}>
        <SegmentedControl
          aria-labelledby={`${id}-format`}
          value={format}
          onValueChange={onFormat}
          options={formats.map((value) => ({ value, label: t.labels[value](first, last) }))}
          className="w-full"
        />
      </PanelGroup>
    </>
  );
}
