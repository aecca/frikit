import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import type { PDFFont } from "pdf-lib";
import { useEffect, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PdfHeader, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import {
  addWatermark,
  cleanText,
  fitWatermark,
  type Layout,
  measureText,
  placeText,
  unsupportedCharacters,
  watermarkFont,
  watermarkGray,
} from "./logic";

function previewSize(page: Size) {
  const width = Math.round(Math.min(320, (420 * page.width) / page.height));
  return { width, height: Math.round((width * page.height) / page.width) };
}

function Editor({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const t = messages.tools["pdf-watermark"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const state = usePdfPages(file, editProblem);
  const [text, setText] = useState(t.defaultText);
  const [layout, setLayout] = useState<Layout>("diagonal");
  const [size, setSize] = useState(60);
  const [opacity, setOpacity] = useState(30);
  const [font, setFont] = useState<PDFFont | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const pages = state.status === "ready" ? state.pages : undefined;
  const page = pages?.sizes[0];
  const shown = page ? previewSize(page) : undefined;
  const preview = usePagePreview(pages, 0, shown?.width);

  useEffect(() => {
    let active = true;
    void watermarkFont().then((loaded) => {
      if (active) setFont(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const clean = cleanText(text);
  const unsupported = font ? unsupportedCharacters(font, clean) : [];
  const problem = !clean ? t.empty : unsupported.length > 0 ? t.unsupported(unsupported.join(" ")) : null;
  const percent = (value: number) => t.percent(value.toLocaleString(locale));

  function change<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setDone(null);
    };
  }

  async function apply() {
    if (state.status !== "ready" || problem || working) return;
    setWorking(true);
    try {
      const bytes = await addWatermark(state.data, { text: clean, layout, size: size / 100, opacity: opacity / 100 });
      const output = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(output, output.name);
      setDone(output);
    } finally {
      setWorking(false);
    }
  }

  const meta =
    state.status === "loading" ? (
      t.reading
    ) : state.status === "problem" ? (
      <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
    ) : (
      `${t.pages(state.pages.sizes.length)} · ${formatBytes(file.size, locale)}`
    );

  function mark() {
    if (!font || !page || problem) return null;
    const measured = measureText(font, clean);
    const fit = fitWatermark(page, measured, layout, size / 100);
    const spot = placeText({ x: 0, y: 0, ...page }, 0, fit.angle, measured.width * fit.fontSize, measured.height * fit.fontSize);
    const y = page.height - spot.y;
    const gray = Math.round(watermarkGray * 255);
    return (
      <svg viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden className="pointer-events-none absolute inset-0 size-full">
        <text
          x={spot.x}
          y={y}
          transform={`rotate(${-spot.rotation} ${spot.x} ${y})`}
          fontSize={fit.fontSize}
          fontFamily="Helvetica, Arial, sans-serif"
          fontWeight={700}
          fill={`rgb(${gray} ${gray} ${gray})`}
          fillOpacity={opacity / 100}
        >
          {clean}
        </text>
      </svg>
    );
  }

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={file} meta={meta} onFiles={onFiles} />
      {state.status === "ready" && (
        <>
          <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:gap-12">
            <div className="grid content-start gap-6">
              <div className="grid max-w-80 gap-2">
                <label htmlFor={`${id}-text`} className="text-sm font-medium">
                  {t.text}
                </label>
                <Input
                  id={`${id}-text`}
                  value={text}
                  maxLength={60}
                  autoComplete="off"
                  onChange={(event) => change(setText)(event.target.value)}
                  aria-invalid={problem !== null}
                  aria-describedby={`${id}-note`}
                />
              </div>
              <div className="grid gap-2">
                <span id={`${id}-layout`} className="text-sm font-medium">
                  {t.layout}
                </span>
                <SegmentedControl
                  aria-labelledby={`${id}-layout`}
                  value={layout}
                  onValueChange={change(setLayout)}
                  options={[
                    { value: "diagonal", label: t.layouts.diagonal },
                    { value: "horizontal", label: t.layouts.horizontal },
                  ]}
                />
              </div>
              {(
                [
                  ["size", t.size, size, setSize, 20, 100],
                  ["opacity", t.opacity, opacity, setOpacity, 10, 100],
                ] as const
              ).map(([key, label, value, set, min, max]) => (
                <div key={key} className="grid w-full max-w-80 gap-2">
                  <div className="flex items-center justify-between text-sm">
                    <span id={`${id}-${key}`} className="font-medium">
                      {label}
                    </span>
                    <span className="text-muted-foreground tabular-nums">{percent(value)}</span>
                  </div>
                  <Slider
                    aria-labelledby={`${id}-${key}`}
                    min={min}
                    max={max}
                    step={5}
                    value={[value]}
                    onValueChange={(next) => change(set)(Array.isArray(next) ? next[0] : next)}
                    className="flex h-9.5 items-center"
                  />
                </div>
              ))}
            </div>
            {page && shown && (
              <div
                className="relative justify-self-center overflow-hidden rounded-sm border bg-muted md:justify-self-end"
                style={{ width: shown.width, height: shown.height }}
              >
                {preview && <img src={preview} alt={t.preview} className="size-full" />}
                {preview && mark()}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" disabled={problem !== null || working} onClick={apply}>
              <DownloadIcon />
              {t.apply}
            </Button>
            <p
              id={`${id}-note`}
              aria-live="polite"
              className={cn("text-sm tabular-nums", problem ? "text-destructive" : "text-muted-foreground")}
            >
              {problem ?? (done ? t.done(state.pages.sizes.length, formatBytes(done.size, locale)) : t.will(state.pages.sizes.length))}
            </p>
          </div>
          {done && <ContinueWith files={() => [done]} />}
        </>
      )}
    </div>
  );
}

export default function PdfWatermark({ lang }: { lang: Lang }) {
  const [file, setFile] = useState<{ id: string; file: File } | null>(null);

  function choose(files: File[]) {
    if (files[0]) setFile({ id: crypto.randomUUID(), file: files[0] });
  }

  if (!file) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;
  return <Editor key={file.id} lang={lang} file={file.file} onFiles={choose} />;
}
