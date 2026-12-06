import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon, ImageUpIcon, SignatureIcon } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PdfHeader, type PdfPages, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button, buttonVariants } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { fileAccept } from "~/lib/file-kinds";
import { formatBytes } from "~/lib/files";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import {
  fitPlacement,
  heightRatio,
  inkFromPhoto,
  type Placement,
  resizePlacement,
  signatureImage,
  signPdf,
  smallestWidth,
  startPlacement,
  type Stroke,
} from "./logic";
import { SignaturePad } from "./signature-pad";

type Mode = "draw" | "photo";
type Signature = { blob: Blob; width: number; height: number };
type PhotoProblem = "unreadable" | "no-ink";
type Photo = { id: string; signature?: Signature; problem?: PhotoProblem };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };

const photoSide = 1600;
const previewWidth = 420;

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

async function readSignaturePhoto(file: File): Promise<Signature | PhotoProblem> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decodeImage(file);
  } catch {
    return "unreadable";
  }
  const scale = Math.min(1, photoSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const source = document.createElement("canvas");
  source.width = width;
  source.height = height;
  const reader = source.getContext("2d", { willReadFrequently: true });
  if (!reader) return "unreadable";
  reader.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const ink = inkFromPhoto(reader.getImageData(0, 0, width, height).data, width, height);
  if (!ink) return "no-ink";
  const output = document.createElement("canvas");
  output.width = ink.width;
  output.height = ink.height;
  output.getContext("2d")?.putImageData(new ImageData(ink.pixels, ink.width, ink.height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
  return blob ? { blob, width: ink.width, height: ink.height } : "unreadable";
}

function PhotoSignature({ photo, url, onChoose }: { photo: Photo | null; url: string | null; onChoose: (file: File) => void }) {
  const t = useMessages().tools["pdf-sign"].ui;
  return (
    <div className="grid justify-items-start gap-3">
      {photo?.signature && url ? (
        <div className="grid aspect-[5/2] w-full place-items-center rounded-lg border border-input bg-white p-4">
          <img src={url} alt={t.photoAlt} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <p className={cn("text-sm", photo?.problem ? "text-destructive" : "text-muted-foreground")}>
          {photo?.problem ? t.problems[photo.problem] : photo ? t.readingPhoto : t.photoHint}
        </p>
      )}
      <FileInput
        accept={fileAccept.image}
        value={[]}
        onValueChange={(files) => {
          if (files[0]) onChoose(files[0]);
        }}
      >
        <FileInputTrigger className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <ImageUpIcon />
          {photo ? t.otherPhoto : t.choosePhoto}
        </FileInputTrigger>
      </FileInput>
    </div>
  );
}

function PageStepper({ index, count, onChange }: { index: number; count: number; onChange: (index: number) => void }) {
  const t = useMessages().tools["pdf-sign"].ui;
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon-sm" aria-label={t.previous} disabled={index === 0} onClick={() => onChange(index - 1)}>
        <ChevronLeftIcon />
      </Button>
      <span aria-live="polite" className="min-w-32 text-center text-sm tabular-nums">
        {t.page(index + 1, count)}
      </span>
      <Button variant="ghost" size="icon-sm" aria-label={t.next} disabled={index === count - 1} onClick={() => onChange(index + 1)}>
        <ChevronRightIcon />
      </Button>
    </div>
  );
}

function Signer({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const t = useMessages().tools["pdf-sign"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const pageCount = pages.sizes.length;
  const [mode, setMode] = useState<Mode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawn, setDrawn] = useState<Signature | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [pageIndex, setPageIndex] = useState(pageCount - 1);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const requestedStrokes = useRef(strokes);
  const page = pages.sizes[pageIndex];
  const signature = mode === "draw" ? drawn : (photo?.signature ?? null);
  const spot = signature ? (placement ? fitPlacement(placement, signature, page) : startPlacement(signature, page)) : null;
  const height = spot && signature ? spot.width * heightRatio(signature, page) : 0;
  const previewUrl = usePagePreview(pages, pageIndex, previewWidth);
  const signatureUrl = useObjectUrl(signature?.blob ?? null);

  function changed() {
    setDone(null);
  }

  async function changeStrokes(next: Stroke[]) {
    setStrokes(next);
    changed();
    requestedStrokes.current = next;
    const image = next.length > 0 ? await signatureImage(next) : null;
    if (requestedStrokes.current === next) setDrawn(image);
  }

  function place(next: Placement) {
    if (!signature) return;
    setPlacement(fitPlacement(next, signature, page));
    changed();
  }

  async function choosePhoto(chosen: File) {
    const photoId = crypto.randomUUID();
    setPhoto({ id: photoId });
    changed();
    const result = await readSignaturePhoto(chosen);
    setPhoto((current) =>
      current?.id === photoId ? { id: photoId, ...(typeof result === "string" ? { problem: result } : { signature: result }) } : current,
    );
  }

  function drag(event: ReactPointerEvent<HTMLElement>, resizing: boolean) {
    const box = frame.current?.getBoundingClientRect();
    if (!spot || !signature || !box || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY, spot };
    target.setPointerCapture(event.pointerId);
    const move = (moved: PointerEvent) => {
      const dx = (moved.clientX - start.x) / box.width;
      const dy = (moved.clientY - start.y) / box.height;
      setPlacement(
        resizing
          ? resizePlacement(start.spot, start.spot.width + dx, signature, page)
          : fitPlacement({ ...start.spot, x: start.spot.x + dx, y: start.spot.y + dy }, signature, page),
      );
      setDone(null);
    };
    const stop = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", stop);
      target.removeEventListener("pointercancel", stop);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", stop);
    target.addEventListener("pointercancel", stop);
  }

  function nudge(event: KeyboardEvent<HTMLDivElement>) {
    const direction = arrows[event.key];
    if (!direction || !spot) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.05 : 0.01;
    place({ ...spot, x: spot.x + direction[0] * step, y: spot.y + direction[1] * step });
  }

  function moveTo(event: MouseEvent<HTMLDivElement>) {
    const box = frame.current?.getBoundingClientRect();
    if (!spot || !box) return;
    const x = (event.clientX - box.left) / box.width - spot.width / 2;
    const y = (event.clientY - box.top) / box.height - height / 2;
    place({ ...spot, x, y });
  }

  async function apply() {
    if (!signature || !spot || working) return;
    setWorking(true);
    try {
      const png = new Uint8Array(await signature.blob.arrayBuffer());
      const bytes = await signPdf(data, pageIndex, spot, png);
      const output = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(output, output.name);
      setDone(output);
    } finally {
      setWorking(false);
    }
  }

  const percent = (value: number) => t.percent(value.toLocaleString(locale));

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={file} meta={`${t.pages(pageCount)} · ${formatBytes(file.size, locale)}`} onFiles={onFiles} />
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:gap-10">
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <span id={`${id}-mode`} className="text-sm font-medium">
              {t.signature}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-mode`}
              value={mode}
              onValueChange={(next) => {
                setMode(next);
                changed();
              }}
              options={[
                { value: "draw", label: t.modes.draw },
                { value: "photo", label: t.modes.photo },
              ]}
            />
          </div>
          {mode === "draw" ? (
            <SignaturePad strokes={strokes} onStrokesChange={changeStrokes} />
          ) : (
            <PhotoSignature photo={photo} url={signatureUrl} onChoose={choosePhoto} />
          )}
          {spot && signature && (
            <div className="grid w-full max-w-80 gap-2">
              <div className="flex items-center justify-between text-sm">
                <span id={`${id}-size`} className="font-medium">
                  {t.size}
                </span>
                <span className="text-muted-foreground tabular-nums">{percent(Math.round(spot.width * 100))}</span>
              </div>
              <Slider
                aria-labelledby={`${id}-size`}
                min={Math.round(smallestWidth * 100)}
                max={100}
                step={1}
                value={[Math.round(spot.width * 100)]}
                onValueChange={(next) => place(resizePlacement(spot, (Array.isArray(next) ? next[0] : next) / 100, signature, page))}
                className="flex h-9.5 items-center"
              />
            </div>
          )}
        </div>
        <div className="grid content-start justify-items-center gap-3">
          {pageCount > 1 && (
            <PageStepper
              index={pageIndex}
              count={pageCount}
              onChange={(next) => {
                setPageIndex(next);
                changed();
              }}
            />
          )}
          <div
            ref={frame}
            onClick={moveTo}
            className="relative w-full overflow-hidden rounded-sm border bg-muted select-none"
            style={{ aspectRatio: `${page.width} / ${page.height}`, maxWidth: previewWidth }}
          >
            {previewUrl && <img src={previewUrl} alt={t.preview(pageIndex + 1)} draggable={false} className="size-full" />}
            {spot && signatureUrl && (
              <div
                role="group"
                tabIndex={0}
                aria-label={t.placed}
                onPointerDown={(event) => drag(event, false)}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={nudge}
                className="absolute cursor-move touch-none outline-1 outline-foreground/40 outline-dashed focus-visible:outline-2 focus-visible:outline-foreground"
                style={{
                  left: `${spot.x * 100}%`,
                  top: `${spot.y * 100}%`,
                  width: `${spot.width * 100}%`,
                  height: `${height * 100}%`,
                }}
              >
                <img src={signatureUrl} alt="" draggable={false} className="pointer-events-none size-full" />
                <span
                  aria-hidden
                  onPointerDown={(event) => drag(event, true)}
                  className="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize touch-none rounded-full border border-foreground/50 bg-background pointer-coarse:-right-3 pointer-coarse:-bottom-3 pointer-coarse:size-6"
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="lg" disabled={!spot || working} onClick={apply}>
            <SignatureIcon />
            {t.apply}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {!spot ? t.needed : done ? t.done(pageIndex + 1, formatBytes(done.size, locale)) : t.will(pageIndex + 1)}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">{t.note}</p>
      </div>
      {done && <ContinueWith files={() => [done]} />}
    </div>
  );
}

function Editor({ lang, file, onFiles }: EditorProps) {
  const messages = useMessages();
  const t = messages.tools["pdf-sign"].ui;
  const state = usePdfPages(file, editProblem);

  if (state.status === "ready") return <Signer lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return (
    <PdfHeader
      lang={lang}
      file={file}
      onFiles={onFiles}
      meta={
        state.status === "loading" ? t.reading : <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
      }
    />
  );
}

export default function PdfSign({ lang }: { lang: Lang }) {
  const [file, setFile] = useState<{ id: string; file: File } | null>(null);

  function choose(files: File[]) {
    if (files[0]) setFile({ id: crypto.randomUUID(), file: files[0] });
  }

  if (!file) return <FileDrop lang={lang} kind="pdf" onFiles={choose} />;
  return <Editor key={file.id} lang={lang} file={file.file} onFiles={choose} />;
}
