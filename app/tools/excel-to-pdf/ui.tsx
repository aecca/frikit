import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { type Dispatch, memo, type RefObject, type SetStateAction, useDeferredValue, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { DropStage } from "~/components/file-drop";
import { DownloadIcon, FileWarningIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes, withExtension } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { afterPaint, paced } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { type OptionBinding, useLinkedOptions } from "~/lib/tool-options";
import { sniffTableFile } from "~/lib/xlsx";
import { type BookImage, type Paper, readStyledBook, type StyledBook, type StyledSheet } from "./book";
import { type Fit, type Gridlines, type Layout, layoutBook, type Margins, type Options, type Orientation } from "./layout";
import { layoutPdf } from "./pdf";
import { PagePicture } from "./preview";

type Texts = Messages["tools"]["excel-to-pdf"]["ui"];
type Problem = keyof Texts["problems"];
type Source = { id: string; name: string; size: number; book: StyledBook };
type Settings = Omit<Options, "sheets" | "paper"> & { paper: Paper | null };
type Extra = "titles" | "headings" | "area" | "hidden" | "numbers";
type Built = { layout: Layout } | { empty: "sheets" | "pages" } | { failed: true };
type Done = { pages: number; size: number; file: File };

const accept = [
  ".xlsx",
  ".xlsm",
  ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel.sheet.macroEnabled.12",
  "application/vnd.ms-excel",
].join(",");
const papers: readonly Paper[] = ["a4", "letter", "legal", "a3"];
const orientations: readonly Orientation[] = ["auto", "portrait", "landscape"];
const fits: readonly Fit[] = ["width", "page", "actual"];
const marginSizes: readonly Margins[] = ["narrow", "normal", "wide"];
const grids: readonly Gridlines[] = ["file", "on", "off"];
const extras: readonly Extra[] = ["titles", "headings", "area", "hidden", "numbers"];
const previewPages = 24;
const lostShown = 12;
const noUrls: readonly string[] = [];
const mobileBar = "sticky bottom-0 z-20 -mx-(--gutter) -mb-4 mt-auto flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden";

const binding: OptionBinding<"excel-to-pdf", Settings> = {
  keys: ["paper", "orientation", "fit", "margins", "grid", "titles", "headings", "area", "hidden", "numbers"],
  start: (options) => ({
    paper: options.paper ?? null,
    orientation: options.orientation ?? "auto",
    fit: options.fit ?? "width",
    margins: options.margins ?? "normal",
    gridlines: options.grid ?? "file",
    titles: options.titles ?? true,
    headings: options.headings ?? false,
    area: options.area ?? true,
    hidden: options.hidden ?? false,
    numbers: options.numbers ?? false,
  }),
  link: ({ paper, gridlines, ...rest }) => ({ ...rest, paper: paper ?? undefined, grid: gridlines }),
};

function fallbackPaper(lang: Lang): Paper {
  return lang === "en" ? "letter" : "a4";
}

function visibleSheets(book: StyledBook) {
  const shown = book.sheets.flatMap((sheet, index) => (sheet.hidden ? [] : [index]));
  return shown.length > 0 ? shown : book.sheets.map((_, index) => index);
}

function hasHiddenCells(sheet: StyledSheet) {
  return sheet.zeroHeight || sheet.columns.some((span) => span.hidden) || [...sheet.rows.values()].some((row) => row.hidden);
}

function offered(extra: Extra, sheets: readonly StyledSheet[]) {
  if (extra === "titles") return sheets.some((sheet) => sheet.titleRows !== null || sheet.titleColumns !== null);
  if (extra === "area") return sheets.some((sheet) => sheet.printArea.length > 0);
  if (extra === "hidden") return sheets.some(hasHiddenCells);
  return true;
}

function lostList(characters: readonly string[]) {
  const shown = characters.slice(0, lostShown).join(" ");
  return characters.length > lostShown ? `${shown} …` : shown;
}

function notesOf(t: Texts, book: StyledBook, sheets: readonly StyledSheet[], layout: Layout | null) {
  const notes: string[] = [];
  if (book.chartSheets > 0 || sheets.some((sheet) => sheet.charts > 0)) notes.push(t.notes.charts);
  if (sheets.some((sheet) => sheet.shapes > 0)) notes.push(t.notes.shapes);
  if (sheets.some((sheet) => sheet.skippedImages > 0)) notes.push(t.notes.images);
  if (sheets.some((sheet) => sheet.conditional)) notes.push(t.notes.conditional);
  if (layout && layout.formulas > 0) notes.push(t.notes.formulas(layout.formulas));
  if (layout && layout.lost.length > 0) notes.push(t.notes.lost(lostList(layout.lost)));
  return notes;
}

function useImageUrls(images: readonly BookImage[]) {
  const [made, setMade] = useState<{ images: readonly BookImage[]; urls: readonly string[] } | null>(null);
  useEffect(() => {
    const urls = images.map((image) => URL.createObjectURL(new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: `image/${image.type}` })));
    setMade({ images, urls });
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [images]);
  return made && made.images === images ? made.urls : noUrls;
}

function useNear(ref: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (near || !element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, near]);
  return near;
}

export default function ExcelToPdf({ lang }: { lang: Lang }) {
  const t = useMessages().tools["excel-to-pdf"].ui;
  const [settings, setSettings] = useLinkedOptions("excel-to-pdf", binding);
  const [source, setSource] = useState<Source | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  async function open(files: File[]) {
    const file = files[0];
    if (!file) return;
    setProblem(null);
    setOpening(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = sniffTableFile(bytes, file.name);
      if (kind !== "xlsx") {
        setProblem(kind === "legacy" || kind === "protected" ? kind : "unsupported");
        return;
      }
      await afterPaint();
      const book = readStyledBook(bytes);
      if (book.sheets.length === 0) {
        setProblem("empty");
        return;
      }
      setSource({ id: crypto.randomUUID(), name: file.name, size: file.size, book });
    } catch {
      setProblem("unreadable");
    } finally {
      setOpening(null);
    }
  }

  const receive = useEffectEvent((files: File[]) => {
    void open(files);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receive(handed);
  }, []);

  const message = problem ? t.problems[problem] : null;
  const reject = () => setProblem("unsupported");

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        {opening ? (
          <Working className="flex-1 fill-mode-both [animation-delay:300ms]" title={t.opening} detail={opening} />
        ) : (
          <FileInput className="flex flex-1 flex-col" accept={accept} value={[]} onValueChange={open} onReject={reject}>
            <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" onSample={open} />
          </FileInput>
        )}
        {message && (
          <p role="alert" className="self-center text-center text-sm text-pretty text-destructive">
            {message}
          </p>
        )}
      </WorkspaceEmpty>
    );
  }

  return (
    <Converter
      key={source.id}
      lang={lang}
      source={source}
      settings={settings}
      onSettings={setSettings}
      message={message}
      opening={opening}
      onFiles={open}
      onReject={reject}
      onClose={() => {
        setSource(null);
        setProblem(null);
      }}
    />
  );
}

function Converter({
  lang,
  source,
  settings,
  onSettings,
  message,
  opening,
  onFiles,
  onReject,
  onClose,
}: {
  lang: Lang;
  source: Source;
  settings: Settings;
  onSettings: Dispatch<SetStateAction<Settings>>;
  message: string | null;
  opening: string | null;
  onFiles: (files: File[]) => void;
  onReject: () => void;
  onClose: () => void;
}) {
  const texts = useMessages().tools["excel-to-pdf"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const { book } = source;
  const [chosen, setChosen] = useState<readonly number[]>(() => visibleSheets(book));
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const images = useImageUrls(book.images);
  const sheets = chosen.flatMap((index) => book.sheets[index] ?? []);
  const paper = settings.paper ?? sheets[0]?.setup.paper ?? fallbackPaper(lang);
  const options = useMemo<Options>(() => ({ ...settings, paper, sheets: chosen }), [settings, paper, chosen]);
  const wanted = useDeferredValue(options);
  const pageTexts = useMemo(() => ({ locale, booleans: t.booleans, page: t.pageNumber }), [locale, t]);
  const built = useMemo((): Built => {
    if (wanted.sheets.length === 0) return { empty: "sheets" };
    try {
      const layout = layoutBook(book, wanted, pageTexts);
      return layout.count > 0 ? { layout } : { empty: "pages" };
    } catch {
      return { failed: true };
    }
  }, [book, wanted, pageTexts]);
  const layout = "layout" in built ? built.layout : null;
  const stale = wanted !== options;
  const notes = notesOf(t, book, sheets, layout);
  const show = (count: number) => formatNumber(count, locale);
  const meta = `${t.summary(chosen.length, layout?.cells ?? 0, layout?.count ?? 0, show)} · ${formatBytes(source.size, locale)}`;
  const shownExtras = extras.filter((extra) => offered(extra, sheets));

  function reset() {
    setDone(null);
    setFailed(false);
  }

  function configure(patch: Partial<Settings>) {
    onSettings((current) => ({ ...current, ...patch }));
    reset();
  }

  function toggle(extra: Extra, value: boolean) {
    const patch: Partial<Settings> = {};
    patch[extra] = value;
    configure(patch);
  }

  function pick(next: readonly number[]) {
    setChosen([...new Set(next)].sort((a, b) => a - b));
    reset();
  }

  async function create() {
    reset();
    setProgress(0);
    try {
      await afterPaint();
      const current = layout && !stale ? layout : layoutBook(book, options, pageTexts);
      if (current.count === 0) return;
      const pace = paced();
      const bytes = await layoutPdf(current, book.images, async (count) => {
        setProgress(count / current.count);
        await pace();
      });
      const name = withExtension(source.name, "pdf");
      const file = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
      saveBlob(file, name);
      setDone({ pages: current.count, size: bytes.length, file });
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  }

  const download = (className: string) =>
    progress !== null ? (
      <WorkingButton className={className} label={t.making} value={progress} />
    ) : (
      <MainButton size="lg" className={className} disabled={!layout} onClick={create}>
        <DownloadIcon />
        {t.download}
      </MainButton>
    );

  return (
    <Workspace>
      <Canvas aria-label={source.name}>
        <CanvasBar title={source.name} meta={meta}>
          <FileInput accept={accept} value={[]} onValueChange={onFiles} onReject={onReject}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
          <Button variant="ghost" size="icon-sm" aria-label={t.clear} onClick={onClose}>
            <XIcon />
          </Button>
        </CanvasBar>
        {message && (
          <p role="alert" className="text-sm text-pretty text-destructive">
            {message}
          </p>
        )}
        {notes.length > 0 && (
          <div role="status" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-pretty text-muted-foreground">
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        )}
        {opening ? (
          <Working className="flex-1" title={t.opening} detail={opening} />
        ) : layout ? (
          <div className={cn("grid content-start gap-3 transition-opacity duration-200 motion-reduce:transition-none", stale && "opacity-60")}>
            {layout.count > previewPages && <p className="text-sm text-muted-foreground">{t.previewCut(previewPages, layout.count)}</p>}
            <div className="grid gap-4">
              {Array.from({ length: Math.min(layout.count, previewPages) }, (_, index) => (
                <Sheet key={index} layout={layout} index={index} images={images} label={t.pageLabel(index + 1)} />
              ))}
            </div>
          </div>
        ) : "failed" in built ? (
          <CanvasProblem icon={<FileWarningIcon />}>{t.problems.unreadable}</CanvasProblem>
        ) : (
          <p className="py-16 text-center text-sm text-pretty text-muted-foreground">{"empty" in built && built.empty === "sheets" ? t.noSheets : t.nothing}</p>
        )}
        {layout && !opening && <div className={mobileBar}>{download("flex-1")}</div>}
      </Canvas>
      <Panel aria-label={texts.name}>
        {book.sheets.length > 1 && <SheetPicker t={t} book={book} chosen={chosen} onChosen={pick} />}
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Choice label={t.paper} value={paper} values={papers} names={t.papers} onChange={(next) => configure({ paper: next })} />
          <Choice label={t.orientation} value={settings.orientation} values={orientations} names={t.orientations} onChange={(next) => configure({ orientation: next })} />
          <Choice className="col-span-2" label={t.fit} value={settings.fit} values={fits} names={t.fits} onChange={(next) => configure({ fit: next })} />
          <Choice label={t.margins} value={settings.margins} values={marginSizes} names={t.marginSizes} onChange={(next) => configure({ margins: next })} />
          <Choice label={t.grid} value={settings.gridlines} values={grids} names={t.grids} onChange={(next) => configure({ gridlines: next })} />
        </div>
        <PanelGroup label={t.options}>
          <div className="grid gap-2.5">
            {shownExtras.map((extra) => (
              <Label key={extra} className="flex w-fit items-center gap-2 text-sm font-normal">
                <Checkbox checked={settings[extra]} onCheckedChange={(checked) => toggle(extra, checked === true)} />
                {t[extra]}
              </Label>
            ))}
          </div>
        </PanelGroup>
        <PanelResult>
          {download("w-full")}
          {failed && (
            <p role="alert" className="text-sm text-pretty text-destructive">
              {t.failed}
            </p>
          )}
          {done && (
            <p role="status" className="text-sm text-pretty text-muted-foreground tabular-nums">
              {t.done(done.pages, formatBytes(done.size, locale))}
            </p>
          )}
          {done && <ContinueWith className="w-full justify-center" files={() => [done.file]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function SheetPicker({ t, book, chosen, onChosen }: { t: Texts; book: StyledBook; chosen: readonly number[]; onChosen: (sheets: readonly number[]) => void }) {
  const every = chosen.length === book.sheets.length;
  return (
    <PanelGroup
      label={t.sheets}
      value={
        <Button variant="link" size="xs" className="h-auto px-0 text-[13px]" onClick={() => onChosen(every ? [] : book.sheets.map((_, index) => index))}>
          {every ? t.none : t.all}
        </Button>
      }
    >
      <div className="-mx-1 -my-2 grid max-h-56 gap-2.5 overflow-y-auto px-1 py-2">
        {book.sheets.map((sheet, index) => (
          <Label key={index} className="flex min-w-0 items-center gap-2 text-sm font-normal">
            <Checkbox
              checked={chosen.includes(index)}
              onCheckedChange={(checked) => onChosen(checked === true ? [...chosen, index] : chosen.filter((item) => item !== index))}
            />
            <span className="min-w-0 truncate">{sheet.name}</span>
            {sheet.hidden && <span className="ml-auto shrink-0 text-muted-foreground">{t.hiddenSheet}</span>}
          </Label>
        ))}
      </div>
    </PanelGroup>
  );
}

function Choice<Value extends string>({
  label,
  value,
  values,
  names,
  onChange,
  className,
}: {
  label: string;
  value: Value;
  values: readonly Value[];
  names: Record<Value, string>;
  onChange: (value: Value) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      <span id={id} className="text-sm font-medium">
        {label}
      </span>
      <Select
        items={values.map((item) => ({ value: item, label: names[item] }))}
        value={value}
        onValueChange={(next: Value | null) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger aria-labelledby={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {values.map((item) => (
            <SelectItem key={item} value={item} label={names[item]}>
              {names[item]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const Sheet = memo(function Sheet({ layout, index, images, label }: { layout: Layout; index: number; images: readonly string[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNear(ref);
  const size = layout.size(index);
  const page = useMemo(() => (near ? layout.page(index) : null), [near, layout, index]);
  return (
    <div
      ref={ref}
      className="mx-auto w-full overflow-hidden rounded-sm bg-white shadow-sm ring-1 ring-black/10"
      style={{ maxWidth: `${Math.round(size.width * 1.4)}px`, aspectRatio: `${size.width} / ${size.height}` }}
    >
      {page && <PagePicture page={page} images={images} label={label} />}
    </div>
  );
});
