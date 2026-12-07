import { cn } from "cn";
import type { PDFFont } from "pdf-lib";
import { useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { planStep } from "~/lib/plan";
import {
  addWatermark,
  cleanText,
  type Layout,
  measureText,
  type Spot,
  spots,
  unsupportedCharacters,
  watermarkFont,
  watermarkGray,
  watermarkMarks,
} from "./logic";
import { PageStrip } from "~/components/page-strip";
import { PageView } from "~/components/page-view";
import { PageRangeField } from "~/components/page-range-field";
import { isWrong, type PageChoice, quickRange, rangeMessage, readRange, startRange, wholeRange } from "~/lib/page-choice";
import { SpotPicker } from "~/components/spot-picker";

type Texts = Messages["tools"]["pdf-watermark"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Look = { spot: Spot; mosaic: boolean; size: number; opacity: number; angle: number };
type Mark = { text: string; measured: Size };
type Result = { pages: number; file?: File };
type Outcome = { text: string; wrong: boolean };

const startLook: Look = { spot: "center", mosaic: false, size: 60, opacity: 30, angle: 45 };
const gray = Math.round(watermarkGray * 255);

export default function PdfWatermark({ lang }: { lang: Lang }) {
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
  if (state.status === "ready") return <Stamper lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function useWatermarkFont() {
  const [font, setFont] = useState<PDFFont | null>(null);

  useEffect(() => {
    let active = true;
    watermarkFont()
      .then((loaded) => {
        if (active) setFont(loaded);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return font;
}

function readMark(t: Texts, font: PDFFont | null, text: string): { mark: Mark | null; problem: string | null } {
  const clean = cleanText(text);
  if (!clean) return { mark: null, problem: t.empty };
  if (!font) return { mark: null, problem: null };
  const unsupported = unsupportedCharacters(font, clean);
  if (unsupported.length > 0) return { mark: null, problem: t.unsupported(unsupported.join(" ")) };
  return { mark: { text: clean, measured: measureText(font, clean) }, problem: null };
}

function layoutOf(look: Look): Layout {
  return { spot: look.spot, mosaic: look.mosaic, size: look.size / 100, angle: look.angle };
}

function outcome(t: Texts, locale: string, count: number, result: Result | null, problem: string | null, choice: PageChoice): Outcome {
  if (result?.file) return { text: t.done(result.pages, formatBytes(result.file.size, locale)), wrong: false };
  if (result) return { text: t.failed, wrong: true };
  if (problem) return { text: problem, wrong: true };
  if (choice.problem) return { text: rangeMessage(t.range, choice.problem, count), wrong: isWrong(choice.problem) };
  return { text: t.will(choice.pages.length, count), wrong: false };
}

function Stamper({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-watermark"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const font = useWatermarkFont();
  const [text, setText] = useState(t.defaultText);
  const [look, setLook] = useState(startLook);
  const [range, setRange] = useState(() => startRange(planStep("pdf-watermark")?.pages, count));
  const [shown, setShown] = useState(() => readRange(range, count).pages[0] ?? 0);
  const [result, setResult] = useState<Result | null>(null);
  const { mark, problem } = readMark(t, font, text);
  const choice = readRange(range, count);
  const chosen = new Set(choice.pages);
  const layout = layoutOf(look);
  const note = outcome(t, locale, count, result, problem, choice);
  const output = result?.file;

  function overlay(index: number) {
    if (!mark || !chosen.has(index)) return null;
    return <Marks page={pages.sizes[index]} mark={mark} layout={layout} opacity={look.opacity / 100} />;
  }

  async function apply() {
    if (!mark || choice.problem) return;
    try {
      const bytes = await addWatermark(data, { ...layout, text: mark.text, opacity: look.opacity / 100, pages: choice.pages });
      const stamped = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(stamped, stamped.name);
      setResult({ pages: choice.pages.length, file: stamped });
    } catch {
      setResult({ pages: choice.pages.length });
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <PageView pages={pages} index={shown} label={t.preview(shown + 1)}>
          {overlay(shown)}
        </PageView>
        {count > 1 && <PageStrip pages={pages} index={shown} label={t.range.label} pageLabel={t.page} overlay={overlay} onSelect={setShown} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(40, Math.round((file.size / 1048576) * 4))} />
        <PanelGroup label={t.text} labelId={`${id}-text`}>
          <Input
            aria-labelledby={`${id}-text`}
            value={text}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => {
              setText(event.target.value);
              setResult(null);
            }}
            aria-invalid={problem !== null}
            aria-describedby={`${id}-note`}
          />
        </PanelGroup>
        <LookGroups
          look={look}
          locale={locale}
          onChange={(patch) => {
            setLook((current) => ({ ...current, ...patch }));
            setResult(null);
          }}
        />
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
          <MainButton size="lg" className="w-full" disabled={!mark || choice.problem !== null} onClick={apply}>
            <DownloadIcon />
            {t.apply}
          </MainButton>
          {output && <ContinueWith className="w-full justify-center" files={() => [output]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Marks({ page, mark, layout, opacity }: { page: Size; mark: Mark; layout: Layout; opacity: number }) {
  const { fontSize, origins } = watermarkMarks(page, mark.measured, layout);
  return (
    <svg viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden className="pointer-events-none absolute inset-0 size-full">
      <g
        fill={`rgb(${gray} ${gray} ${gray})`}
        fillOpacity={opacity}
        fontFamily="Helvetica, Arial, sans-serif"
        fontWeight={700}
        fontSize={fontSize}
      >
        {origins.map((origin) => {
          const y = page.height - origin.y;
          return (
            <text
              key={`${origin.x}:${origin.y}`}
              x={origin.x}
              y={y}
              transform={`rotate(${-layout.angle} ${origin.x} ${y})`}
              textLength={mark.measured.width * fontSize}
              lengthAdjust="spacingAndGlyphs"
              className="whitespace-pre"
            >
              {mark.text}
            </text>
          );
        })}
      </g>
    </svg>
  );
}

function LookGroups({ look, locale, onChange }: { look: Look; locale: string; onChange: (patch: Partial<Look>) => void }) {
  const t = useMessages().tools["pdf-watermark"].ui;
  const id = useId();
  const percent = (value: number) => t.percent(formatNumber(value, locale));
  return (
    <>
      <PanelGroup label={t.position} labelId={id}>
        <div className="flex items-center gap-4">
          <SpotPicker
            spots={spots}
            value={look.spot}
            labels={t.positions}
            labelledBy={id}
            disabled={look.mosaic}
            onChange={(spot) => onChange({ spot })}
          />
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox checked={look.mosaic} onCheckedChange={(checked) => onChange({ mosaic: checked === true })} />
            {t.mosaic}
          </Label>
        </div>
      </PanelGroup>
      <SliderGroup label={t.size} value={look.size} shown={percent(look.size)} min={10} max={100} onChange={(size) => onChange({ size })} />
      <SliderGroup
        label={t.opacity}
        value={look.opacity}
        shown={percent(look.opacity)}
        min={10}
        max={100}
        onChange={(opacity) => onChange({ opacity })}
      />
      <SliderGroup
        label={t.rotation}
        value={look.angle}
        shown={`${formatNumber(look.angle, locale)}°`}
        min={-90}
        max={90}
        onChange={(angle) => onChange({ angle })}
      />
    </>
  );
}

function SliderGroup({
  label,
  value,
  shown,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <PanelGroup label={label} labelId={id} value={shown}>
      <Slider
        aria-labelledby={id}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        className="flex h-6 items-center"
      />
    </PanelGroup>
  );
}
