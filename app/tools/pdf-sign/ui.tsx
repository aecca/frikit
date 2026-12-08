import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { type PointerEvent, type RefObject, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageUpIcon, PlusIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { fileAccept } from "~/lib/file-kinds";
import { formatBytes } from "~/lib/files";
import type { Point, Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { rangesOf, rangeText } from "~/lib/page-ranges";
import { useRemembering } from "~/lib/stored";
import { PageStrip } from "~/components/page-strip";
import { PageView } from "~/components/page-view";
import { fitPlacement, freePlacement, heightRatio, placeAt, type Placement, signPdf, startPlacement } from "./logic";
import { PlacedSignature } from "./placed-signature";
import { type Photo, type Placed, type Signature, useSignature } from "./signature";
import { SignaturePad } from "./signature-pad";

type Texts = Messages["tools"]["pdf-sign"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Result = { pages: number; file?: File };
type Outcome = { text: string; wrong: boolean };

const dragSlop = 6;

function outcome(t: Texts, locale: string, result: Result | null, signature: Signature | null, signed: readonly number[]): Outcome {
  if (result?.file) return { text: t.done(result.pages, formatBytes(result.file.size, locale)), wrong: false };
  if (result) return { text: t.failed, wrong: true };
  if (!signature) return { text: t.needed, wrong: false };
  if (signed.length === 0) return { text: t.unplaced, wrong: false };
  return { text: t.will(signed.length, rangeText(rangesOf(signed.map((page) => page + 1)))), wrong: false };
}

function byPage(placements: readonly Placed[]) {
  const pages = new Map<number, Placed[]>();
  for (const placed of placements) pages.set(placed.page, [...(pages.get(placed.page) ?? []), placed]);
  return pages;
}

export default function PdfSign({ lang }: { lang: Lang }) {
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
  if (state.status === "ready") return <Signer lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

function Signer({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const texts = useMessages().tools["pdf-sign"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const frame = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(count - 1);
  const [placements, setPlacements] = useState<Placed[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const sign = useSignature(placeFirst);
  const { signature } = sign;
  const url = useObjectUrl(signature?.blob ?? null);
  const page = pages.sizes[shown];
  const grouped = byPage(placements);
  const signed = [...grouped.keys()].sort((a, b) => a - b);
  const note = outcome(t, locale, result, signature, signed);
  const output = result?.file;

  function add(spot: Placement) {
    const placed = { id: crypto.randomUUID(), page: shown, spot };
    setPlacements((current) => [...current, placed]);
    setSelected(placed.id);
    setResult(null);
  }

  function placeFirst(ready: Signature) {
    setResult(null);
    if (placements.length === 0) add(freePlacement([], ready, page));
  }

  function placeHere() {
    if (!signature) return;
    const taken = (grouped.get(shown) ?? []).map((placed) => fitPlacement(placed.spot, signature, page));
    add(freePlacement(taken, signature, page));
  }

  function dropAt(point: Point) {
    const box = frame.current?.getBoundingClientRect();
    if (!signature || !box) return;
    const at = { x: (point.x - box.left) / box.width, y: (point.y - box.top) / box.height };
    if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1) return;
    add(placeAt(at, startPlacement(signature, page).width, signature, page));
  }

  function move(placedId: string, spot: Placement) {
    setPlacements((current) => current.map((placed) => (placed.id === placedId ? { ...placed, spot } : placed)));
    setResult(null);
  }

  function remove(placedId: string) {
    setPlacements((current) => current.filter((placed) => placed.id !== placedId));
    setSelected(null);
    setResult(null);
  }

  function go(index: number) {
    setShown(index);
    setSelected(null);
  }

  function overlay(index: number) {
    const here = grouped.get(index);
    if (!signature || !url || !here) return null;
    return <SignatureMarks placements={here} signature={signature} url={url} page={pages.sizes[index]} />;
  }

  async function apply() {
    if (!signature || signed.length === 0) return;
    try {
      const png = new Uint8Array(await signature.blob.arrayBuffer());
      const spots = placements.map((placed) => ({ page: placed.page, spot: fitPlacement(placed.spot, signature, pages.sizes[placed.page]) }));
      const bytes = await signPdf(data, spots, png);
      const done = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(done, done.name);
      setResult({ pages: signed.length, file: done });
    } catch {
      setResult({ pages: signed.length });
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <PageView
          ref={frame}
          pages={pages}
          index={shown}
          label={t.preview(shown + 1)}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          {signature && url && (
            <SheetSignatures
              placements={grouped.get(shown) ?? []}
              signature={signature}
              url={url}
              page={page}
              selected={selected}
              frame={frame}
              onSelect={setSelected}
              onChange={move}
              onRemove={remove}
            />
          )}
        </PageView>
        {count > 1 && <PageStrip pages={pages} index={shown} label={t.list} pageLabel={t.page} overlay={overlay} onSelect={go} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <SignatureGroup sign={sign} url={url} />
        <PlaceButton label={t.add(shown + 1)} url={url} disabled={!signature} onPlace={placeHere} onDrop={dropAt} />
        <PanelResult>
          <p aria-live="polite" className={cn("min-h-5 text-sm text-pretty tabular-nums", note.wrong ? "text-destructive" : "text-muted-foreground")}>
            {note.text}
          </p>
          <MainButton size="lg" className="w-full" disabled={!signature || signed.length === 0} onClick={apply}>
            <DownloadIcon />
            {t.apply}
          </MainButton>
          {output && <ContinueWith className="w-full justify-center" files={() => [output]} />}
          <p className="text-[13px] text-pretty text-muted-foreground">{t.note}</p>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function SheetSignatures({
  placements,
  signature,
  url,
  page,
  selected,
  frame,
  onSelect,
  onChange,
  onRemove,
}: {
  placements: readonly Placed[];
  signature: Signature;
  url: string;
  page: Size;
  selected: string | null;
  frame: RefObject<HTMLDivElement | null>;
  onSelect: (id: string) => void;
  onChange: (id: string, spot: Placement) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <>
      {placements.map((placed) => (
        <PlacedSignature
          key={placed.id}
          placed={placed}
          signature={signature}
          url={url}
          page={page}
          selected={placed.id === selected}
          frame={frame}
          onSelect={onSelect}
          onChange={onChange}
          onRemove={onRemove}
        />
      ))}
    </>
  );
}

function SignatureMarks({ placements, signature, url, page }: { placements: readonly Placed[]; signature: Signature; url: string; page: Size }) {
  return (
    <>
      {placements.map((placed) => {
        const spot = fitPlacement(placed.spot, signature, page);
        const height = spot.width * heightRatio(signature, page);
        return (
          <img
            key={placed.id}
            src={url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute"
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.width * 100}%`, height: `${height * 100}%` }}
          />
        );
      })}
    </>
  );
}

function SignatureGroup({ sign, url }: { sign: ReturnType<typeof useSignature>; url: string | null }) {
  const t = useMessages().tools["pdf-sign"].ui;
  const id = useId();
  const remember = useRemembering();
  return (
    <PanelGroup label={t.signature} labelId={id}>
      <SegmentedControl
        aria-labelledby={id}
        value={sign.mode}
        onValueChange={sign.switchMode}
        options={[
          { value: "draw", label: t.modes.draw },
          { value: "photo", label: t.modes.photo },
        ]}
        className="w-full"
      />
      {sign.mode === "draw" ? (
        <SignaturePad strokes={sign.strokes} onStrokesChange={sign.draw} />
      ) : (
        <PhotoSignature photo={sign.photo} url={url} onChoose={sign.choosePhoto} />
      )}
      {remember && sign.signature && (
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={sign.keeping} onCheckedChange={(checked) => sign.setKeeping(checked === true)} />
          {t.remember}
        </Label>
      )}
    </PanelGroup>
  );
}

function PhotoStatus({ t, photo, url }: { t: Texts; photo: Photo | null; url: string | null }) {
  if (photo?.signature && url) {
    return (
      <div className="grid aspect-[5/2] w-full place-items-center rounded-lg border border-input bg-white p-4">
        <img src={url} alt={t.photoAlt} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }
  if (!photo) return null;
  return <p className={cn("text-sm", photo.problem ? "text-destructive" : "text-muted-foreground")}>{photo.problem ? t.problems[photo.problem] : t.readingPhoto}</p>;
}

function PhotoSignature({ photo, url, onChoose }: { photo: Photo | null; url: string | null; onChoose: (file: File) => void }) {
  const t = useMessages().tools["pdf-sign"].ui;
  return (
    <div className="grid justify-items-start gap-3">
      <PhotoStatus t={t} photo={photo} url={url} />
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

function PlaceButton({
  label,
  url,
  disabled,
  onPlace,
  onDrop,
}: {
  label: string;
  url: string | null;
  disabled: boolean;
  onPlace: () => void;
  onDrop: (point: Point) => void;
}) {
  const [ghost, setGhost] = useState<Point | null>(null);
  const ghostElement = useRef<HTMLImageElement>(null);
  const dragged = useRef(false);

  function grab(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    const start = { x: event.clientX, y: event.clientY };
    const pointerId = event.pointerId;
    const controller = new AbortController();
    const { signal } = controller;
    let moving = false;
    const follow = (moved: globalThis.PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      if (moving) {
        ghostElement.current?.style.setProperty("left", `${moved.clientX}px`);
        ghostElement.current?.style.setProperty("top", `${moved.clientY}px`);
        return;
      }
      moving = Math.hypot(moved.clientX - start.x, moved.clientY - start.y) >= dragSlop;
      if (moving) setGhost({ x: moved.clientX, y: moved.clientY });
    };
    window.addEventListener("pointermove", follow, { signal });
    const end = (ended: globalThis.PointerEvent) => {
      if (ended.pointerId !== pointerId) return;
      controller.abort();
      setGhost(null);
      if (!moving) return;
      dragged.current = true;
      window.setTimeout(() => {
        dragged.current = false;
      }, 0);
      if (ended.type === "pointerup") onDrop({ x: ended.clientX, y: ended.clientY });
    };
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", end, { signal });
  }

  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        disabled={disabled}
        onPointerDown={grab}
        onClick={() => {
          if (!dragged.current) onPlace();
        }}
      >
        <PlusIcon />
        {label}
      </Button>
      {ghost && url && (
        <img
          ref={ghostElement}
          src={url}
          alt=""
          draggable={false}
          className="pointer-events-none fixed z-50 w-32 -translate-x-1/2 -translate-y-1/2 opacity-80"
          style={{ left: ghost.x, top: ghost.y }}
        />
      )}
    </>
  );
}
