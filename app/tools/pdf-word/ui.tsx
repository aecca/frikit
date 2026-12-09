import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { DropStage } from "~/components/file-drop";
import { DownloadIcon, FileTextIcon, FileWarningIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { WorkingOver } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, extensionOf, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { isLowMemoryDevice } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineFailure, useEngineProgress, useEngineWorking, usePdfEngine } from "~/lib/mupdf/engine";
import type { EngineJobs, PdfFault } from "~/lib/mupdf/types";
import type { SourceDocument, SourcePage } from "~/lib/mupdf/word";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { OcrBox } from "~/lib/ocr/engine";
import { ocrDownloadSize, openOcrReader } from "~/lib/ocr/reader";
import { useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { writeDocx } from "./docx";
import { buildWordDocument, type OcrLine, type PageScan, readsAsText } from "./layout";
import type { Block, Picture, WordDocument } from "./model";
import { WordPreview } from "./preview";

type Source = { id: string; file: File };
type Engine = ReturnType<typeof usePdfEngine>;
type Reading = { progress: number } | { problem: PdfFault } | { source: SourceDocument };
type Reads = { lines: Map<number, OcrLine[]>; scans: Map<number, PageScan> };
type EngineOutput = EngineJobs["docx"]["output"];
type Busy = { title: string; value: number | null };

const accept = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const docxType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const previewPages = 40;
const sheet = "mx-auto w-full max-w-[44rem] rounded-sm bg-white shadow-sm ring-1 ring-black/10";
const skeleton = ["w-1/2", "w-full", "w-11/12", "w-full", "w-10/12", "w-full", "w-2/3"];

function isDocx(file: File) {
  return extensionOf(file.name) === "docx" || file.type.includes("wordprocessingml");
}

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

export default function PdfWord({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-word"].ui;
  const [source, setSource] = useState<Source | null>(null);
  const engine = usePdfEngine(source !== null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  const receiveHanded = useEffectEvent((files: File[]) => open(files));

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receiveHanded(handed);
  }, []);

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileInput className="flex flex-1 flex-col" accept={accept} value={[]} onValueChange={open}>
          <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" onSample={open} />
        </FileInput>
      </WorkspaceEmpty>
    );
  }
  if (isDocx(source.file)) return <WordToPdf key={source.id} lang={lang} file={source.file} engine={engine} onFiles={open} />;
  return <PdfToWord key={source.id} lang={lang} file={source.file} engine={engine} onFiles={open} />;
}

function OtherFile({ onFiles }: { onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-word"].ui;
  return (
    <FileInput accept={accept} value={[]} onValueChange={onFiles}>
      <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
    </FileInput>
  );
}

function SheetLoading({ note, working }: { note?: ReactNode; working?: ReactNode }) {
  return (
    <div className="grid content-start gap-4">
      {note}
      <WorkingOver className={`${sheet} aspect-[1/1.3]`} working={working}>
        <div aria-busy className="grid content-start gap-3.5 p-[9%]">
          {skeleton.map((width, index) => (
            <div key={index} className={`h-2.5 animate-pulse rounded-full bg-zinc-200 motion-reduce:animate-none ${width}`} />
          ))}
        </div>
      </WorkingOver>
    </div>
  );
}

function Actions({ wide, busy, children }: { wide: boolean; busy: Busy | null; children: ReactNode }) {
  if (busy) return <WorkingButton className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"} label={busy.title} value={busy.value} />;
  return children;
}

function Notes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div role="status" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-pretty text-muted-foreground">
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  );
}

const mobileBar = "sticky bottom-0 z-20 -mx-(--gutter) -mb-4 mt-auto flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden";
const separator = "mx-1.5 hidden h-5 w-px bg-border @2xl/main:block";

function useWordSource(file: File, engine: Engine) {
  const ready = engine.model.state === "ready";
  const [reading, setReading] = useState<Reading>({ progress: 0 });

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    pdf
      .word(file, (progress) => {
        if (!cancelled) setReading({ progress });
      })
      .then(
        (source) => {
          if (!cancelled) setReading({ source });
        },
        (error: unknown) => {
          if (!cancelled) setReading({ problem: faultOf(error) });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file]);

  return reading;
}

function picturesOf(blocks: Block[]): Picture[] {
  return blocks.flatMap((block) =>
    block.kind === "picture" ? [block] : block.kind === "table" ? block.rows.flatMap((row) => row.cells.flatMap((cell) => picturesOf(cell.blocks))) : [],
  );
}

function usePictureUrls(doc: WordDocument | null) {
  const [urls, setUrls] = useState(() => new Map<Uint8Array, string>());

  useEffect(() => {
    if (!doc) return;
    const made = new Map<Uint8Array, string>();
    const blocks = [...doc.pages.flatMap((page) => page.blocks), ...doc.header, ...doc.footer, ...(doc.first?.header ?? []), ...(doc.first?.footer ?? [])];
    for (const picture of picturesOf(blocks)) {
      if (!made.has(picture.data)) made.set(picture.data, URL.createObjectURL(new Blob([picture.data as Uint8Array<ArrayBuffer>], { type: `image/${picture.type}` })));
    }
    setUrls(made);
    return () => {
      for (const url of made.values()) URL.revokeObjectURL(url);
    };
  }, [doc]);

  return (picture: Picture) => urls.get(picture.data);
}

function hasContent(doc: WordDocument) {
  return doc.pages.some((page) => page.blocks.length > 0);
}

function PdfToWord({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-word"].ui;
  const locale = useNumberLocale(lang);
  const reading = useWordSource(file, engine);
  const [reads, setReads] = useState<Reads | null>(null);
  const [ocr, setOcr] = useState<Busy | null>(null);
  const source = "source" in reading ? reading.source : null;
  const unread = useMemo(() => (source ? source.pages.flatMap((page, index) => (page.needsOcr ? [index] : [])) : []), [source]);
  const settled = source !== null && (unread.length === 0 || reads !== null);
  const doc = useMemo(() => (source && settled ? buildWordDocument(source, reads?.lines, reads?.scans) : null), [source, settled, reads]);
  const pictureUrl = usePictureUrls(doc);
  const problem = "problem" in reading ? t.problems[problemKey(reading.problem)] : doc && !hasContent(doc) ? t.empty : null;
  const pages = source?.pages.length;
  const meta = ["PDF → Word (.docx)", pages ? t.pages(pages) : null, formatBytes(file.size, locale)].filter(Boolean).join(" · ");
  const loading = useEngineProgress(engine);
  const engineWorking = useEngineWorking(engine);
  const parsed = engine.model.state === "ready" && "progress" in reading ? reading.progress : null;
  const late = useSlow(parsed !== null);
  const ocrPass = source !== null && unread.length > 0 && !settled;
  const busy = doc || problem ? null : (loading ?? (parsed !== null ? { title: t.reading, value: parsed } : ocrPass ? ocr : null));
  const notes = doc
    ? [t.toWordNote, reads && reads.lines.size > 0 ? t.readWithOcr(reads.lines.size) : null, reads && reads.scans.size > 0 ? t.asImages(reads.scans.size) : null].filter(
        (note) => note !== null,
      )
    : [];

  function download() {
    if (!doc) return;
    saveBlob(new Blob([writeDocx(doc) as Uint8Array<ArrayBuffer>], { type: docxType }), `${baseName(file.name)}.docx`);
  }

  function actions(wide: boolean) {
    return (
      <Actions wide={wide} busy={busy}>
        <MainButton size={wide ? "default" : "lg"} className={wide ? undefined : "min-w-0 flex-1"} disabled={!doc} onClick={download}>
          <DownloadIcon />
          {t.downloadDocx}
        </MainButton>
      </Actions>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={meta}>
          <OtherFile onFiles={onFiles} />
          {!problem && <span aria-hidden className={separator} />}
          {!problem && <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>}
        </CanvasBar>
        <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 6))} />
        <PdfEngineFailure engine={engine} />
        <Notes notes={notes} />
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem>
        ) : doc ? (
          <div className="grid content-start gap-3">
            {doc.pages.length > previewPages && <p className="text-sm text-muted-foreground">{t.previewCut(previewPages, doc.pages.length)}</p>}
            <WordPreview doc={doc} source={pictureUrl} limit={previewPages} label={t.pageLabel} />
          </div>
        ) : source && unread.length > 0 ? (
          <OcrPass lang={lang} file={file} engine={engine} source={source} pages={unread} onStatus={setOcr} onDone={setReads} />
        ) : (
          <SheetLoading working={late && parsed !== null ? <Working title={t.reading} value={parsed} /> : engineWorking} />
        )}
        {!problem && <div className={mobileBar}>{actions(false)}</div>}
      </Canvas>
    </Workspace>
  );
}

function linesFrom(boxes: OcrBox[], page: SourcePage): OcrLine[] {
  return boxes.map((box) => ({
    text: box.text,
    box: [box.x * page.width, box.y * page.height, (box.x + box.width) * page.width, (box.y + box.height) * page.height],
  }));
}

function OcrPass({
  lang,
  file,
  engine,
  source,
  pages,
  onStatus,
  onDone,
}: {
  lang: Lang;
  file: File;
  engine: Engine;
  source: SourceDocument;
  pages: number[];
  onStatus: (status: Busy | null) => void;
  onDone: (reads: Reads) => void;
}) {
  const messages = useMessages();
  const t = messages.tools["pdf-word"].ui;
  const model = messages.components.modelStatus;
  const locale = useNumberLocale(lang);
  const reader = useModel({ open: openOcrReader, size: ocrDownloadSize, needed: true });
  const [step, setStep] = useState<{ order: number; value: number } | null>(null);
  const [skipping, setSkipping] = useState(false);
  const started = useRef(false);
  const stopped = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function finish(lines: Map<number, OcrLine[]>, scans: Map<number, PageScan>) {
    const pdf = engine.engine.current;
    for (const index of pages) {
      if (!alive.current || !pdf) return;
      if (lines.has(index) || scans.has(index)) continue;
      try {
        scans.set(index, { data: await pdf.render(file, index, 1600), type: "png" });
      } catch {
        continue;
      }
    }
    if (alive.current) onDone({ lines, scans });
  }

  const run = useEffectEvent(async () => {
    const ocr = reader.engine.current;
    const pdf = engine.engine.current;
    if (!ocr || !pdf || started.current) return;
    started.current = true;
    const lines = new Map<number, OcrLine[]>();
    const scans = new Map<number, PageScan>();
    const longest = isLowMemoryDevice() ? 1400 : 2000;
    for (const [order, index] of pages.entries()) {
      if (stopped.current || !alive.current) break;
      setStep({ order, value: order / pages.length });
      try {
        const image = await pdf.render(file, index, longest);
        const result = stopped.current
          ? null
          : await ocr.read(new Blob([image as Uint8Array<ArrayBuffer>], { type: "image/png" }), 0, (done, total) => {
              if (alive.current) setStep({ order, value: (order + (total > 0 ? done / total : 0)) / pages.length });
            });
        if (result && "text" in result && readsAsText(result.boxes)) lines.set(index, linesFrom(result.boxes, source.pages[index]));
        else scans.set(index, { data: image, type: "png" });
      } catch {
        continue;
      }
    }
    await finish(lines, scans);
  });

  useEffect(() => {
    if (reader.model.state === "ready") void run();
  }, [reader.model.state]);

  function skip() {
    if (stopped.current) return;
    stopped.current = true;
    setSkipping(true);
    if (!started.current) {
      started.current = true;
      reader.stop();
      void finish(new Map(), new Map());
    }
  }

  const working = reader.model.state === "ready" ? step : null;
  const downloading = reader.model.state === "downloading" ? reader.model : null;
  const failed = reader.model.state === "failed" && !skipping;
  let status: Busy | null = null;
  if (skipping) status = { title: t.skipping, value: null };
  else if (working) status = { title: t.ocrProgress(working.order + 1, pages.length), value: working.value };
  else if (downloading) status = { title: model.downloading, value: downloading.total > 0 ? downloading.loaded / downloading.total : null };
  else if (!failed) status = { title: model.preparing, value: null };
  const title = status?.title ?? null;
  const value = status?.value ?? null;

  useEffect(() => {
    onStatus(title === null ? null : { title, value });
  }, [title, value, onStatus]);

  let notice: ReactNode = null;
  if (failed) {
    notice = (
      <div className="grid justify-items-center gap-3 p-6">
        <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} />
        <Button variant="outline" onClick={skip}>
          {t.skip}
        </Button>
      </div>
    );
  } else if (title !== null) {
    notice = (
      <Working
        title={title}
        detail={downloading && downloading.total > 0 ? model.downloaded(formatNumber(downloading.loaded / 1048576, locale, 1), formatBytes(downloading.total, locale)) : undefined}
        value={value}
        onCancel={skipping ? undefined : skip}
      />
    );
  }

  return (
    <SheetLoading
      note={
        <p className="flex items-center gap-2 text-sm text-pretty text-muted-foreground">
          <FileTextIcon className="size-4 shrink-0" />
          {t.drawnText(pages.length, source.pages.length)}
        </p>
      }
      working={notice}
    />
  );
}

type Made = EngineOutput & { file: File };

function useWordPdf(file: File, engine: Engine) {
  const ready = engine.model.state === "ready";
  const [made, setMade] = useState<Made | { problem: PdfFault } | null>(null);

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    pdf.docx(file).then(
      (result) => {
        if (cancelled) return;
        const name = `${baseName(file.name)}.pdf`;
        setMade({ ...result, file: new File([result.data as Uint8Array<ArrayBuffer>], name, { type: "application/pdf" }) });
      },
      (error: unknown) => {
        if (!cancelled) setMade({ problem: faultOf(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file]);

  return made;
}

function PdfSheet({ pages, index, label }: { pages: PdfPages; index: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string>();
  const size = pages.sizes[index];

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return pages.watch(element, index, setUrl);
  }, [pages, index]);

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className="mx-auto w-full overflow-hidden rounded-sm bg-white shadow-sm ring-1 ring-black/10"
      style={{ maxWidth: `${Math.round(size.width * 1.4)}px`, aspectRatio: `${size.width} / ${size.height}` }}
    >
      {url && <img src={url} alt="" draggable={false} className="pointer-events-none size-full" />}
    </div>
  );
}

function PdfSheets({ file }: { file: File }) {
  const messages = useMessages();
  const t = messages.tools["pdf-word"].ui;
  const state = usePdfPages(file);
  if (state.status === "loading") return <SheetLoading />;
  if (state.status === "problem") {
    return <CanvasProblem icon={<FileWarningIcon />}>{state.problem === "offline" ? messages.pdfProblems.offline : t.toPdfFailed}</CanvasProblem>;
  }
  const total = state.pages.sizes.length;
  return (
    <div className="grid content-start gap-3">
      {total > previewPages && <p className="text-sm text-muted-foreground">{t.previewCut(previewPages, total)}</p>}
      <div className="grid gap-4">
        {state.pages.sizes.slice(0, previewPages).map((_, index) => (
          <PdfSheet key={index} pages={state.pages} index={index} label={t.pageLabel(index + 1)} />
        ))}
      </div>
    </div>
  );
}

function WordToPdf({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-word"].ui;
  const locale = useNumberLocale(lang);
  const made = useWordPdf(file, engine);
  const result = made && "file" in made ? made : null;
  const problem = made && "problem" in made ? (made.problem === "broken" ? t.unreadable : t.toPdfFailed) : null;
  const meta = ["Word (.docx) → PDF", result ? t.pages(result.pages) : null, formatBytes(file.size, locale)].filter(Boolean).join(" · ");
  const loading = useEngineProgress(engine);
  const engineWorking = useEngineWorking(engine);
  const converting = engine.model.state === "ready" && made === null;
  const late = useSlow(converting);
  const busy = result || problem ? null : (loading ?? (converting ? { title: t.converting, value: null } : null));
  const notes = result && result.fonts.length > 0 ? [t.fontsSwapped(new Intl.ListFormat(lang, { type: "conjunction" }).format(result.fonts), result.fonts.length)] : [];

  function actions(wide: boolean) {
    return (
      <Actions wide={wide} busy={busy}>
        {result && wide && <ContinueWith files={() => [result.file]} />}
        <MainButton
          size={wide ? "default" : "lg"}
          className={wide ? undefined : "min-w-0 flex-1"}
          disabled={!result}
          onClick={() => result && saveBlob(result.file, result.file.name)}
        >
          <DownloadIcon />
          {t.downloadPdf}
        </MainButton>
      </Actions>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={meta}>
          <OtherFile onFiles={onFiles} />
          {!problem && <span aria-hidden className={separator} />}
          {!problem && <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>}
        </CanvasBar>
        <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 10))} />
        <PdfEngineFailure engine={engine} />
        <Notes notes={notes} />
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem>
        ) : result ? (
          <PdfSheets file={result.file} />
        ) : (
          <SheetLoading working={late ? <Working title={t.converting} /> : engineWorking} />
        )}
        {!problem && <div className={mobileBar}>{actions(false)}</div>}
      </Canvas>
    </Workspace>
  );
}
