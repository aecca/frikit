import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PdfHeader, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { addPageNumbers, type Align, numberGray, numbering, numberMargin, numberSize, type Place } from "./logic";

type Format = "number" | "of" | "page";

const formats: Format[] = ["number", "of", "page"];

function parseStart(text: string, locale: string) {
  const value = parseNumber(text, locale);
  return value !== null && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

function previewSize(page: Size) {
  const width = Math.round(Math.min(240, (320 * page.width) / page.height));
  return { width, height: Math.round((width * page.height) / page.width) };
}

function percent(part: number, whole: number) {
  return `${(part / whole) * 100}%`;
}

function Editor({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const t = messages.tools["pdf-page-numbers"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const state = usePdfPages(file, editProblem);
  const [place, setPlace] = useState<Place>("bottom");
  const [align, setAlign] = useState<Align>("center");
  const [format, setFormat] = useState<Format>("number");
  const [startText, setStartText] = useState("1");
  const [skipFirst, setSkipFirst] = useState(false);
  const [done, setDone] = useState<{ count: number; size: number; file: File } | null>(null);

  const pages = state.status === "ready" ? state.pages : undefined;
  const pageCount = pages?.sizes.length ?? 0;
  const skip = skipFirst && pageCount > 1;
  const previewPage = skip ? 2 : 1;
  const page = pages?.sizes[previewPage - 1];
  const shown = page ? previewSize(page) : null;
  const shownWidth = shown?.width;
  const preview = usePagePreview(pages, previewPage - 1, shownWidth);

  const start = parseStart(startText, locale);
  const plan = numbering(pageCount, start ?? 1, skip);
  const label = start === null ? null : t.labels[format](start, plan.last);

  function change<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setDone(null);
    };
  }

  function labelStyle(page: Size): CSSProperties {
    const margin = numberMargin(page);
    const gray = Math.round(numberGray * 255);
    return {
      fontFamily: "Helvetica, Arial, sans-serif",
      fontSize: Math.max(8, ((shownWidth ?? 0) * numberSize) / page.width),
      color: `rgb(${gray} ${gray} ${gray})`,
      top: place === "top" ? percent(margin, page.height) : undefined,
      bottom: place === "bottom" ? percent(margin, page.height) : undefined,
      left: align === "left" ? percent(margin, page.width) : align === "center" ? "50%" : undefined,
      right: align === "right" ? percent(margin, page.width) : undefined,
      transform: align === "center" ? "translateX(-50%)" : undefined,
    };
  }

  async function apply() {
    if (state.status !== "ready" || start === null) return;
    const bytes = await addPageNumbers(state.data, { place, align, start, skipFirst: skip, label: t.labels[format] });
    const output = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
    saveBlob(output, output.name);
    setDone({ count: plan.count, size: bytes.length, file: output });
  }

  const formatItems = formats.map((value) => ({ value, label: t.labels[value](start ?? 1, plan.last) }));

  const meta =
    state.status === "loading" ? (
      t.reading
    ) : state.status === "problem" ? (
      <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
    ) : (
      `${t.pages(pageCount)} · ${formatBytes(file.size, locale)}`
    );

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={file} meta={meta} onFiles={onFiles} />
      {state.status === "ready" && (
        <>
          <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:gap-12">
            <div className="grid content-start gap-6">
              <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
                <div className="grid gap-2">
                  <span id={`${id}-place`} className="text-sm font-medium">
                    {t.place}
                  </span>
                  <SegmentedControl
                    aria-labelledby={`${id}-place`}
                    value={place}
                    onValueChange={change(setPlace)}
                    options={[
                      { value: "bottom", label: t.places.bottom },
                      { value: "top", label: t.places.top },
                    ]}
                  />
                </div>
                <div className="grid gap-2">
                  <span id={`${id}-align`} className="text-sm font-medium">
                    {t.align}
                  </span>
                  <SegmentedControl
                    aria-labelledby={`${id}-align`}
                    value={align}
                    onValueChange={change(setAlign)}
                    options={[
                      { value: "left", label: t.aligns.left },
                      { value: "center", label: t.aligns.center },
                      { value: "right", label: t.aligns.right },
                    ]}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
                <div className="grid gap-2">
                  <label htmlFor={`${id}-format`} className="text-sm font-medium">
                    {t.format}
                  </label>
                  <Select
                    items={formatItems}
                    value={format}
                    onValueChange={(value: Format | null) => value && change(setFormat)(value)}
                  >
                    <SelectTrigger id={`${id}-format`} className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {formatItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <label htmlFor={`${id}-start`} className="text-sm font-medium">
                    {t.start}
                  </label>
                  <Input
                    id={`${id}-start`}
                    inputMode="numeric"
                    autoComplete="off"
                    value={startText}
                    onChange={(event) => change(setStartText)(event.target.value)}
                    onFocus={(event) => event.target.select()}
                    aria-invalid={start === null}
                    aria-describedby={`${id}-note`}
                    className="w-24 tabular-nums"
                  />
                </div>
              </div>
              {pageCount > 1 && (
                <Label className="flex w-fit items-center gap-2 font-normal">
                  <Checkbox checked={skipFirst} onCheckedChange={(checked) => change(setSkipFirst)(checked === true)} />
                  {t.skipFirst}
                </Label>
              )}
            </div>
            {page && shown && (
              <div
                className="relative overflow-hidden rounded-sm border bg-muted"
                style={{ width: shown.width, height: shown.height }}
              >
                {preview && (
                  <>
                    <img src={preview} alt={t.preview(previewPage)} className="size-full" />
                    {label && (
                      <span aria-hidden className="pointer-events-none absolute leading-none whitespace-nowrap" style={labelStyle(page)}>
                        {label}
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" disabled={start === null || plan.count === 0} onClick={apply}>
              <DownloadIcon />
              {t.apply}
            </Button>
            <p
              id={`${id}-note`}
              aria-live="polite"
              className={cn("text-sm tabular-nums", start === null ? "text-destructive" : "text-muted-foreground")}
            >
              {done
                ? t.done(done.count, formatBytes(done.size, locale))
                : start === null
                  ? t.badStart
                  : t.will(plan.count, start, plan.last)}
            </p>
          </div>
          {done && <ContinueWith files={() => [done.file]} />}
        </>
      )}
    </div>
  );
}

export default function PdfPageNumbers({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);

  function choose(files: File[]) {
    if (files[0]) setSource({ id: crypto.randomUUID(), file: files[0] });
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;
  return <Editor key={source.id} lang={lang} file={source.file} onFiles={choose} />;
}
