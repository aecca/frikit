import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { DropStage } from "~/components/file-drop";
import { DownloadIcon, FileTextIcon, FileWarningIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, extensionOf, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { isLowMemoryDevice } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { EngineJobs, PdfFault } from "~/lib/mupdf/types";
import type { SourceDocument, SourcePage } from "~/lib/mupdf/word";
import { useNumberLocale } from "~/lib/numbers";
import type { OcrBox } from "~/lib/ocr/engine";
import { ocrDownloadSize, openOcrReader } from "~/lib/ocr/reader";
import type { Lang } from "~/lib/paths";
import { writeDocx } from "./docx";
import { buildWordDocument, type OcrLine, type PageScan } from "./layout";
import type { Block, Picture, WordDocument } from "./model";
import { WordPreview } from "./preview";

type Source = { id: string; file: File };
type Engine = ReturnType<typeof usePdfEngine>;
type Reading = { progress: number } | { problem: PdfFault } | { source: SourceDocument };
type Reads = { lines: Map<number, OcrLine[]>; scans: Map<number, PageScan> };
type EngineOutput = EngineJobs["docx"]["output"];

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
          <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" />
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

function SheetLoading({ children }: { children?: ReactNode }) {
  return (
    <div className="grid content-start gap-4">
      {children}
      <div aria-busy className={`${sheet} grid aspect-[1/1.3] content-start gap-3.5 p-[9%]`}>
        {skeleton.map((width, index) => (
          <div key={index} className={`h-2.5 animate-pulse rounded-full bg-zinc-200 ${width}`} />
        ))}
      </div>
    </div>
  );
}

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
  const texts = useMessages().tools["pdf-word"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const reading = useWordSource(file, engine);
  const [reads, setReads] = useState<Reads | null>(null);
  const source = "source" in reading ? reading.source : null;
  const unread = useMemo(() => (source ? source.pages.flatMap((page, index) => (page.needsOcr ? [index] : [])) : []), [source]);
  const settled = source !== null && (unread.length === 0 || reads !== null);
  const doc = useMemo(() => (source && settled ? buildWordDocument(source, reads?.lines, reads?.scans) : null), [source, settled, reads]);
  const pictureUrl = usePictureUrls(doc);
  const problem = "problem" in reading ? t.problems[problemKey(reading.problem)] : doc && !hasContent(doc) ? t.empty : null;
  const pages = source?.pages.length;
  const meta = ["PDF → Word (.docx)", pages ? t.pages(pages) : null, formatBytes(file.size, locale)].filter(Boolean).join(" · ");

  function download() {
    if (!doc) return;
    saveBlob(new Blob([writeDocx(doc) as Uint8Array<ArrayBuffer>], { type: docxType }), `${baseName(file.name)}.docx`);
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
        <CanvasBar title={file.name} meta={meta}>
          <OtherFile onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem>
        ) : doc ? (
          <div className="grid content-start gap-3">
            {doc.pages.length > previewPages && <p className="text-sm text-muted-foreground">{t.previewCut(previewPages, doc.pages.length)}</p>}
            <WordPreview doc={doc} source={pictureUrl} limit={previewPages} label={t.pageLabel} />
          </div>
        ) : source && unread.length > 0 ? (
          <OcrPass lang={lang} file={file} engine={engine} source={source} pages={unread} onDone={setReads} />
        ) : (
          <SheetLoading>
            {engine.model.state === "ready" && "progress" in reading && <JobProgress label={t.reading} value={reading.progress} />}
          </SheetLoading>
        )}
      </Canvas>
      {!problem && (
        <Panel aria-label={texts.name}>
          <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 6))} />
          <PdfEngineStatus engine={engine} />
          {doc && (
            <PanelGroup label={t.summary}>
              <p className="text-sm text-pretty text-muted-foreground">{t.toWordNote}</p>
              {reads && reads.lines.size > 0 && <p className="text-sm text-pretty text-muted-foreground">{t.readWithOcr(reads.lines.size)}</p>}
              {reads && reads.scans.size > 0 && <p className="text-sm text-pretty text-muted-foreground">{t.asImages(reads.scans.size)}</p>}
            </PanelGroup>
          )}
          <PanelResult>
            <MainButton size="lg" className="w-full" disabled={!doc} onClick={download}>
              <DownloadIcon />
              {t.downloadDocx}
            </MainButton>
          </PanelResult>
        </Panel>
      )}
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
  onDone,
}: {
  lang: Lang;
  file: File;
  engine: Engine;
  source: SourceDocument;
  pages: number[];
  onDone: (reads: Reads) => void;
}) {
  const t = useMessages().tools["pdf-word"].ui;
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
        if (result && "text" in result && result.boxes.length > 0) lines.set(index, linesFrom(result.boxes, source.pages[index]));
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
  return (
    <SheetLoading>
      <div className="grid gap-3">
        <p className="flex items-center gap-2 text-sm text-pretty text-muted-foreground">
          <FileTextIcon className="size-4 shrink-0" />
          {t.drawnText(pages.length, source.pages.length)}
        </p>
        {skipping ? (
          <JobProgress label={t.skipping} value={null} />
        ) : working ? (
          <JobProgress label={t.ocrProgress(working.order + 1, pages.length)} value={working.value} onCancel={skip} />
        ) : (
          <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} onCancel={skip} />
        )}
        {reader.model.state === "failed" && !skipping && (
          <Button variant="outline" className="justify-self-start" onClick={skip}>
            {t.skip}
          </Button>
        )}
      </div>
    </SheetLoading>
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
  const t = useMessages().tools["pdf-word"].ui;
  const state = usePdfPages(file);
  if (state.status === "loading") return <SheetLoading />;
  if (state.status === "problem") return <CanvasProblem icon={<FileWarningIcon />}>{t.toPdfFailed}</CanvasProblem>;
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
  const texts = useMessages().tools["pdf-word"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const made = useWordPdf(file, engine);
  const result = made && "file" in made ? made : null;
  const problem = made && "problem" in made ? (made.problem === "broken" ? t.unreadable : t.toPdfFailed) : null;
  const meta = ["Word (.docx) → PDF", result ? t.pages(result.pages) : null, formatBytes(file.size, locale)].filter(Boolean).join(" · ");

  return (
    <Workspace>
      <Canvas aria-label={file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
        <CanvasBar title={file.name} meta={meta}>
          <OtherFile onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{problem}</CanvasProblem>
        ) : result ? (
          <PdfSheets file={result.file} />
        ) : (
          <SheetLoading>{engine.model.state === "ready" && <JobProgress label={t.converting} value={null} />}</SheetLoading>
        )}
      </Canvas>
      {!problem && (
        <Panel aria-label={texts.name}>
          <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 10))} />
          <PdfEngineStatus engine={engine} />
          {result && result.fonts.length > 0 && (
            <PanelGroup label={t.summary}>
              <p className="text-sm text-pretty text-muted-foreground">
                {t.fontsSwapped(new Intl.ListFormat(lang, { type: "conjunction" }).format(result.fonts), result.fonts.length)}
              </p>
            </PanelGroup>
          )}
          <PanelResult>
            <MainButton size="lg" className="w-full" disabled={!result} onClick={() => result && saveBlob(result.file, result.file.name)}>
              <DownloadIcon />
              {t.downloadPdf}
            </MainButton>
            {result && <ContinueWith className="w-full justify-center" files={() => [result.file]} />}
          </PanelResult>
        </Panel>
      )}
    </Workspace>
  );
}
