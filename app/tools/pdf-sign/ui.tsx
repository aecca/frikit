import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon, ImageUpIcon, SignatureIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PdfHeader, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button, buttonVariants } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { saveBlob } from "~/lib/download";
import { fileAccept } from "~/lib/file-kinds";
import { formatBytes } from "~/lib/files";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob } from "~/lib/pdf-edit";
import { pdfProblems } from "~/lib/pdf-problems";
import {
  fitPlacement,
  heightRatio,
  inkFromPhoto,
  type Placement,
  resizePlacement,
  signedName,
  signPdf,
  smallestWidth,
  startPlacement,
} from "./logic";
import { SignaturePad, type Stroke, signatureImage } from "./signature-pad";

type Mode = "draw" | "photo";
type Signature = { blob: Blob; width: number; height: number };
type PhotoProblem = "unreadable" | "no-ink";
type Photo = { id: string; signature?: Signature; problem?: PhotoProblem };

const photoSide = 1600;
const previewWidth = 420;

const texts = {
  es: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Leyendo…",
    signature: "Tu firma",
    modes: { draw: "Dibujar", photo: "Usar una foto" },
    choosePhoto: "Elegir foto",
    otherPhoto: "Elegir otra foto",
    photoHint: "Una foto de cerca y con buena luz de tu firma en papel blanco.",
    readingPhoto: "Leyendo la foto…",
    problems: {
      unreadable: "No se pudo abrir esta imagen.",
      "no-ink": "No encontramos una firma clara en esta foto. Prueba con una más de cerca y con buena luz.",
    },
    photoAlt: "Tu firma, sin el fondo",
    page: (page: number, total: number) => `Página ${page} de ${total}`,
    previous: "Página anterior",
    next: "Página siguiente",
    preview: (page: number) => `Página ${page} del PDF`,
    placed: "Firma en la página. Muévela con las flechas.",
    size: "Tamaño",
    apply: "Firmar y descargar",
    needed: "Primero dibuja tu firma o elige una foto.",
    will: (page: number) => `Se firmará la página ${page}.`,
    done: (page: number, size: string) => `Listo: página ${page} firmada, ${size}.`,
    note: "Es una firma visible, no una firma digital certificada.",
    percent: (value: string) => `${value} %`,
  },
  pt: {
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Lendo…",
    signature: "Sua assinatura",
    modes: { draw: "Desenhar", photo: "Usar uma foto" },
    choosePhoto: "Escolher foto",
    otherPhoto: "Escolher outra foto",
    photoHint: "Uma foto de perto e com boa luz da sua assinatura em papel branco.",
    readingPhoto: "Lendo a foto…",
    problems: {
      unreadable: "Não foi possível abrir esta imagem.",
      "no-ink": "Não encontramos uma assinatura nítida nesta foto. Tente uma mais de perto e com boa luz.",
    },
    photoAlt: "Sua assinatura, sem o fundo",
    page: (page: number, total: number) => `Página ${page} de ${total}`,
    previous: "Página anterior",
    next: "Próxima página",
    preview: (page: number) => `Página ${page} do PDF`,
    placed: "Assinatura na página. Mova com as setas.",
    size: "Tamanho",
    apply: "Assinar e baixar",
    needed: "Primeiro desenhe sua assinatura ou escolha uma foto.",
    will: (page: number) => `A página ${page} será assinada.`,
    done: (page: number, size: string) => `Pronto: página ${page} assinada, ${size}.`,
    note: "É uma assinatura visível, não uma assinatura digital certificada.",
    percent: (value: string) => `${value}%`,
  },
  en: {
    pages: (pages: number) => (pages === 1 ? "1 page" : `${pages} pages`),
    reading: "Reading…",
    signature: "Your signature",
    modes: { draw: "Draw", photo: "Use a photo" },
    choosePhoto: "Choose photo",
    otherPhoto: "Choose another photo",
    photoHint: "A close, well-lit photo of your signature on white paper.",
    readingPhoto: "Reading the photo…",
    problems: {
      unreadable: "This image could not be opened.",
      "no-ink": "We couldn’t find a clear signature in this photo. Try a closer one with good light.",
    },
    photoAlt: "Your signature, without the background",
    page: (page: number, total: number) => `Page ${page} of ${total}`,
    previous: "Previous page",
    next: "Next page",
    preview: (page: number) => `Page ${page} of the PDF`,
    placed: "Signature on the page. Move it with the arrow keys.",
    size: "Size",
    apply: "Sign and download",
    needed: "First draw your signature or choose a photo.",
    will: (page: number) => `Page ${page} will be signed.`,
    done: (page: number, size: string) => `Done: page ${page} signed, ${size}.`,
    note: "This is a visible signature, not a certified digital signature.",
    percent: (value: string) => `${value}%`,
  },
} satisfies Record<Lang, unknown>;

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

function Editor({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const state = usePdfPages(file, editProblem);
  const [mode, setMode] = useState<Mode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawn, setDrawn] = useState<Signature | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [chosenPage, setChosenPage] = useState<number | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<File | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const pages = state.status === "ready" ? state.pages : undefined;
  const pageCount = pages?.sizes.length ?? 0;
  const pageIndex = chosenPage ?? Math.max(0, pageCount - 1);
  const page = pages?.sizes[pageIndex];
  const signature = mode === "draw" ? drawn : (photo?.signature ?? null);
  const spot = signature && page ? (placement ? fitPlacement(placement, signature, page) : startPlacement(signature, page)) : null;
  const previewUrl = usePagePreview(pages, pageIndex, previewWidth);
  const signatureUrl = useObjectUrl(signature?.blob ?? null);

  useEffect(() => {
    if (strokes.length === 0) {
      setDrawn(null);
      return;
    }
    let cancelled = false;
    void signatureImage(strokes).then((image) => {
      if (!cancelled && image) setDrawn(image);
    });
    return () => {
      cancelled = true;
    };
  }, [strokes]);

  function changed() {
    setDone(null);
  }

  function place(next: Placement) {
    if (!signature || !page) return;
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
    if (!spot || !signature || !page || !box || (event.pointerType === "mouse" && event.button !== 0)) return;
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
    if (!spot || !signature || !page || !box) return;
    const height = spot.width * heightRatio(signature, page);
    const x = (event.clientX - box.left) / box.width - spot.width / 2;
    const y = (event.clientY - box.top) / box.height - height / 2;
    place({ ...spot, x, y });
  }

  async function apply() {
    if (state.status !== "ready" || !signature || !spot || working) return;
    setWorking(true);
    try {
      const png = new Uint8Array(await signature.blob.arrayBuffer());
      const bytes = await signPdf(state.data, pageIndex, spot, png);
      const output = new File([pdfBlob(bytes)], signedName(file.name, lang), { type: "application/pdf" });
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
      <span className="text-destructive">{pdfProblems[lang][state.problem]}</span>
    ) : (
      `${t.pages(state.pages.sizes.length)} · ${formatBytes(file.size, locale)}`
    );
  const percent = (value: number) => t.percent(value.toLocaleString(locale));
  const height = spot && signature && page ? spot.width * heightRatio(signature, page) : 0;

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={file} meta={meta} onFiles={onFiles} />
      {state.status === "ready" && page && (
        <>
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
                <SignaturePad
                  lang={lang}
                  strokes={strokes}
                  onStrokesChange={(next) => {
                    setStrokes(next);
                    changed();
                  }}
                />
              ) : (
                <div className="grid justify-items-start gap-3">
                  {photo?.signature && signatureUrl ? (
                    <div className="grid aspect-[5/2] w-full place-items-center rounded-lg border border-input bg-white p-4">
                      <img src={signatureUrl} alt={t.photoAlt} className="max-h-full max-w-full object-contain" />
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
                      if (files[0]) void choosePhoto(files[0]);
                    }}
                  >
                    <FileInputTrigger className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                      <ImageUpIcon />
                      {photo ? t.otherPhoto : t.choosePhoto}
                    </FileInputTrigger>
                  </FileInput>
                </div>
              )}
              {spot && (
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
                    onValueChange={(next) => {
                      if (signature) place(resizePlacement(spot, (Array.isArray(next) ? next[0] : next) / 100, signature, page));
                    }}
                    className="flex h-9.5 items-center"
                  />
                </div>
              )}
            </div>
            <div className="grid content-start justify-items-center gap-3">
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.previous}
                    disabled={pageIndex === 0}
                    onClick={() => {
                      setChosenPage(pageIndex - 1);
                      changed();
                    }}
                  >
                    <ChevronLeftIcon />
                  </Button>
                  <span aria-live="polite" className="min-w-32 text-center text-sm tabular-nums">
                    {t.page(pageIndex + 1, pageCount)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.next}
                    disabled={pageIndex === pageCount - 1}
                    onClick={() => {
                      setChosenPage(pageIndex + 1);
                      changed();
                    }}
                  >
                    <ChevronRightIcon />
                  </Button>
                </div>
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
        </>
      )}
    </div>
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
