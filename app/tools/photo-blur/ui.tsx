import { cn } from "cn";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useId,
  useReducer,
  useRef,
  useState,
} from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, Redo2Icon, ScanFaceIcon, Trash2Icon, Undo2Icon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { ModelWorking } from "~/components/model-working";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Tip } from "~/components/ui/tooltip";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { fitCanvas } from "~/lib/canvas-size";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Box } from "~/lib/geometry";
import { decodeImage, encodeCanvas, fitWithin, formatOfType, type ImageFormat, imageFormats, paint, UnsupportedFormatError } from "~/lib/image";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { fitStage, stage, stageCover } from "~/lib/stage";
import { type DetectStage, detectFacesInImage, type FaceBox } from "./face-detector";
import {
  applyRedactionsToCanvas,
  type Corner,
  emptyHistory,
  historyReducer,
  type Look,
  moveBox,
  normalizeBox,
  placeRegion,
  type RedactMode,
  type RedactRegion,
  redactedFileName,
  removeRegion,
  resizeBox,
  restyleRegion,
  type Step,
} from "./logic";

type DraftBox = { startX: number; startY: number; endX: number; endY: number };
type Change = "commit" | "patch";
type Decoded = { status: "ready"; bitmap: ImageBitmap; preview: HTMLCanvasElement };
type Picture = { status: "loading" } | { status: "unreadable" } | Decoded;
type Exported = { file: File; size: number; reduced: { width: number; height: number } | null };
type Busy = { label: string; value: number | null };

const previewSide = 1400;
const solidColors = ["#111111", "#ffffff", "#dc2626"];
const handles: Corner[] = ["nw", "sw", "se"];
const arrows = new Map<string, [number, number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);

const handlePlace: Record<Corner, string> = {
  nw: "-top-[5px] -left-[5px] cursor-nwse-resize pointer-coarse:-top-2 pointer-coarse:-left-2",
  ne: "-top-[5px] -right-[5px] cursor-nesw-resize pointer-coarse:-top-2 pointer-coarse:-right-2",
  sw: "-bottom-[5px] -left-[5px] cursor-nesw-resize pointer-coarse:-bottom-2 pointer-coarse:-left-2",
  se: "-right-[5px] -bottom-[5px] cursor-nwse-resize pointer-coarse:-right-2 pointer-coarse:-bottom-2",
};

function faceRegions(faces: FaceBox[], image: ImageBitmap, look: Look): RedactRegion[] {
  const w = Math.max(1, image.width);
  const h = Math.max(1, image.height);
  return faces.map((face) => {
    const padX = face.width * 0.14;
    const padY = face.height * 0.16;
    const box = normalizeBox((face.x - padX) / w, (face.y - padY) / h, (face.x + face.width + padX) / w, (face.y + face.height + padY) / h);
    return { id: crypto.randomUUID(), ...look, ...box };
  });
}

async function redactAt(bitmap: ImageBitmap, regions: RedactRegion[], format: ImageFormat, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    applyRedactionsToCanvas(ctx, bitmap, width, height, regions, format === "jpeg" ? "#ffffff" : undefined);
    try {
      return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? 0.92 : undefined), format };
    } catch (error) {
      if (!(error instanceof UnsupportedFormatError)) throw error;
      return { blob: await encodeCanvas(canvas, "png"), format: "png" as const };
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function redactedImage(bitmap: ImageBitmap, regions: RedactRegion[], format: ImageFormat) {
  try {
    return { ...(await redactAt(bitmap, regions, format, bitmap.width, bitmap.height)), reduced: null };
  } catch (error) {
    const fit = fitCanvas(bitmap.width, bitmap.height);
    if (!fit.reduced) throw error;
    return { ...(await redactAt(bitmap, regions, format, fit.width, fit.height)), reduced: { width: fit.width, height: fit.height } };
  }
}

function useDecodedImage(file: File | null): Picture | null {
  const [loaded, setLoaded] = useState<{ file: File; picture: Picture } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    let made: Decoded | null = null;
    decodeImage(file).then(
      (bitmap) => {
        if (!active) {
          bitmap.close();
          return;
        }
        const size = fitWithin(bitmap.width, bitmap.height, previewSide, previewSide);
        made = { status: "ready", bitmap, preview: paint(bitmap, size.width, size.height) };
        setLoaded({ file, picture: made });
      },
      () => {
        if (active) setLoaded({ file, picture: { status: "unreadable" } });
      },
    );
    return () => {
      active = false;
      if (!made) return;
      made.bitmap.close();
      made.preview.width = 0;
      made.preview.height = 0;
    };
  }, [file]);

  if (!file) return null;
  return loaded?.file === file ? loaded.picture : { status: "loading" };
}

function Zone({
  region,
  number,
  selected,
  focused,
  frame,
  hint,
  onSelect,
  onPlace,
  onRemove,
}: {
  region: RedactRegion;
  number: number;
  selected: boolean;
  focused: boolean;
  frame: RefObject<HTMLDivElement | null>;
  hint: string;
  onSelect: (id: string) => void;
  onPlace: (id: string, box: Box, change: Change) => void;
  onRemove: (id: string) => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focused) ref.current?.focus({ preventScroll: true });
  }, [focused]);

  function drag(event: ReactPointerEvent<HTMLElement>, corner: Corner | null) {
    const bounds = frame.current?.getBoundingClientRect();
    if (!bounds || bounds.width === 0 || bounds.height === 0) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    onSelect(region.id);
    const target: HTMLElement = event.currentTarget;
    const origin: Box = { x: region.x, y: region.y, width: region.width, height: region.height };
    const start = { x: event.clientX, y: event.clientY };
    const controller = new AbortController();
    const { signal } = controller;
    let moved = false;
    target.setPointerCapture(event.pointerId);
    target.addEventListener(
      "pointermove",
      (next) => {
        if (!moved && Math.hypot(next.clientX - start.x, next.clientY - start.y) < 2) return;
        const dx = (next.clientX - start.x) / bounds.width;
        const dy = (next.clientY - start.y) / bounds.height;
        onPlace(region.id, corner ? resizeBox(origin, corner, dx, dy) : moveBox(origin, dx, dy), moved ? "patch" : "commit");
        moved = true;
      },
      { signal },
    );
    target.addEventListener("pointerup", () => controller.abort(), { signal });
    target.addEventListener("pointercancel", () => controller.abort(), { signal });
  }

  function press(event: ReactKeyboardEvent<HTMLDivElement>) {
    const arrow = arrows.get(event.key);
    if (!arrow || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.05 : 0.01;
    const box = event.altKey ? resizeBox(region, "se", arrow[0] * step, arrow[1] * step) : moveBox(region, arrow[0] * step, arrow[1] * step);
    onPlace(region.id, box, event.repeat ? "patch" : "commit");
  }

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      data-zone=""
      aria-label={t.areaLabel(number)}
      aria-describedby={hint}
      onPointerDown={(event) => drag(event, null)}
      onFocus={() => onSelect(region.id)}
      onKeyDown={press}
      style={{
        left: `${region.x * 100}%`,
        top: `${region.y * 100}%`,
        width: `${region.width * 100}%`,
        height: `${region.height * 100}%`,
      }}
      className={cn(
        "absolute cursor-move touch-none rounded-[2px] outline-none",
        selected
          ? "z-10 shadow-[0_0_0_2px_var(--color-brand),0_0_0_3px_rgb(255_255_255/0.85)]"
          : "shadow-[0_0_0_1px_rgb(255_255_255/0.9),0_0_0_2px_rgb(0_0_0/0.35)] hover:shadow-[0_0_0_2px_rgb(255_255_255/0.95),0_0_0_3px_rgb(0_0_0/0.4)]",
      )}
    >
      {selected && (
        <>
          {handles.map((corner) => (
            <span
              key={corner}
              aria-hidden
              data-handle={corner}
              onPointerDown={(event) => drag(event, corner)}
              className={cn(
                "absolute size-2.5 touch-none rounded-[2px] border border-brand bg-white shadow-xs before:absolute before:-inset-2.5 pointer-coarse:size-4",
                handlePlace[corner],
              )}
            />
          ))}
          <button
            type="button"
            aria-label={`${t.deleteArea}: ${t.areaLabel(number)}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onRemove(region.id)}
            className="absolute -top-3 -right-3 grid size-6 place-items-center rounded-full border bg-background text-foreground shadow-xs outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:-top-4 pointer-coarse:-right-4 pointer-coarse:size-8"
          >
            <XIcon className="size-3.5" />
          </button>
        </>
      )}
    </div>
  );
}

function Stage({
  picture,
  regions,
  look,
  selectedId,
  focusId,
  cover,
  onSelect,
  onDraw,
  onPlace,
  onRemove,
}: {
  picture: Decoded;
  regions: RedactRegion[];
  look: Look;
  selectedId: string | null;
  focusId: string | null;
  cover?: ReactNode;
  onSelect: (id: string | null) => void;
  onDraw: (box: Box) => void;
  onPlace: (id: string, box: Box, change: Change) => void;
  onRemove: (id: string) => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drawing = useRef<DraftBox | null>(null);
  const [draft, setDraft] = useState<DraftBox | null>(null);
  const hint = useId();
  const { preview } = picture;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== preview.width || canvas.height !== preview.height) {
      canvas.width = preview.width;
      canvas.height = preview.height;
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const shown = draft
      ? [...regions, { id: "draft", ...look, ...normalizeBox(draft.startX, draft.startY, draft.endX, draft.endY) }]
      : regions;
    applyRedactionsToCanvas(ctx, preview, preview.width, preview.height, shown);
  }, [preview, regions, draft, look]);

  function pointAt(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function start(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = pointAt(event);
    onSelect(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = { startX: point.x, startY: point.y, endX: point.x, endY: point.y };
    setDraft(drawing.current);
  }

  function extend(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drawing.current;
    if (!current) return;
    const point = pointAt(event);
    drawing.current = { ...current, endX: point.x, endY: point.y };
    setDraft(drawing.current);
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drawing.current;
    if (!current) return;
    drawing.current = null;
    setDraft(null);
    if (event.type !== "pointerup") return;
    const box = normalizeBox(current.startX, current.startY, current.endX, current.endY);
    if (box.width < 0.015 || box.height < 0.015) return;
    onDraw(box);
  }

  const draftBox = draft ? normalizeBox(draft.startX, draft.startY, draft.endX, draft.endY) : null;

  return (
    <div className={stage}>
      <div
        ref={frameRef}
        onPointerDown={start}
        onPointerMove={extend}
        onPointerUp={finish}
        onPointerCancel={finish}
        style={fitStage(preview.width / preview.height)}
        className="relative cursor-crosshair touch-none rounded-md bg-card shadow-[0_1px_3px_oklch(0_0_0/12%)] select-none"
      >
        <canvas ref={canvasRef} className="pointer-events-none block size-full rounded-md" />
        {regions.map((region, index) => (
          <Zone
            key={region.id}
            region={region}
            number={index + 1}
            selected={region.id === selectedId}
            focused={region.id === focusId}
            frame={frameRef}
            hint={hint}
            onSelect={onSelect}
            onPlace={onPlace}
            onRemove={onRemove}
          />
        ))}
        {draftBox && (
          <div
            aria-hidden
            style={{
              left: `${draftBox.x * 100}%`,
              top: `${draftBox.y * 100}%`,
              width: `${draftBox.width * 100}%`,
              height: `${draftBox.height * 100}%`,
            }}
            className="pointer-events-none absolute rounded-[2px] border-2 border-dashed border-brand bg-brand/10"
          />
        )}
        {cover && (
          <div className="contents" onPointerDown={(event) => event.stopPropagation()}>
            {cover}
          </div>
        )}
      </div>
      <p id={hint} className="sr-only">
        {t.keyboardHint}
      </p>
    </div>
  );
}

function EffectControls({ look, onChange }: { look: Look; onChange: (change: Partial<Look>, mode: Change) => void }) {
  const t = useMessages().tools["photo-blur"].ui;
  const id = useId();
  const sliding = useRef(false);
  return (
    <>
      <PanelGroup label={t.effect} labelId={`${id}-mode`}>
        <SegmentedControl
          aria-labelledby={`${id}-mode`}
          value={look.mode}
          onValueChange={(mode: RedactMode) => onChange({ mode }, "commit")}
          options={[
            { value: "blur", label: t.modes.blur },
            { value: "pixelate", label: t.modes.pixelate },
            { value: "solid", label: t.modes.solid },
          ]}
        />
      </PanelGroup>

      {look.mode !== "solid" ? (
        <PanelGroup label={t.strength} labelId={`${id}-strength`} value={`${look.strength} %`}>
          <Slider
            aria-labelledby={`${id}-strength`}
            min={15}
            max={100}
            step={5}
            value={[look.strength]}
            onValueChange={(value) => {
              onChange({ strength: Array.isArray(value) ? value[0] : value }, sliding.current ? "patch" : "commit");
              sliding.current = true;
            }}
            onValueCommit={() => {
              sliding.current = false;
            }}
            className="flex h-8 items-center"
          />
        </PanelGroup>
      ) : (
        <PanelGroup label={t.barColor}>
          <div className="flex items-center gap-2">
            {solidColors.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                aria-pressed={look.color === swatch}
                onClick={() => onChange({ color: swatch }, "commit")}
                className={cn(
                  "size-7 rounded-full border transition-transform",
                  look.color === swatch ? "scale-110 ring-2 ring-foreground ring-offset-2" : "hover:scale-105",
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </PanelGroup>
      )}
    </>
  );
}

function AreaControls({
  canDetect,
  detecting,
  message,
  selected,
  hasRegions,
  onDetect,
  onDelete,
  onClear,
}: {
  canDetect: boolean;
  detecting: Busy | null;
  message: string | null;
  selected: boolean;
  hasRegions: boolean;
  onDetect: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  return (
    <>
      {canDetect && (
        <div className="grid gap-1.5">
          {detecting ? (
            <WorkingButton className="h-8 w-full px-3.5 text-[13px]" label={detecting.label} value={detecting.value} />
          ) : (
            <Button variant="outline" size="sm" onClick={onDetect} className="w-full gap-1.5">
              <ScanFaceIcon className="size-4" />
              {t.detectFaces}
            </Button>
          )}
          {message && <p className="text-xs text-muted-foreground">{message}</p>}
        </div>
      )}

      {(selected || hasRegions) && (
        <div className="flex flex-wrap gap-2">
          {selected && (
            <Button variant="destructive" size="sm" onClick={onDelete} className="flex-1 gap-1.5">
              <Trash2Icon className="size-3.5" />
              {t.deleteArea}
            </Button>
          )}
          {hasRegions && (
            <Button variant="outline" size="sm" onClick={onClear} className="flex-1">
              {t.clearAll}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function ExportControls({
  format,
  ready,
  exporting,
  failed,
  exported,
  locale,
  onFormat,
  onDownload,
}: {
  format: ImageFormat;
  ready: boolean;
  exporting: boolean;
  failed: boolean;
  exported: Exported | null;
  locale: string;
  onFormat: (format: ImageFormat) => void;
  onDownload: () => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  const id = useId();
  return (
    <>
      <PanelGroup label={t.format} labelId={`${id}-format`}>
        <SegmentedControl
          aria-labelledby={`${id}-format`}
          value={format}
          onValueChange={onFormat}
          options={[
            { value: "jpeg", label: "JPG" },
            { value: "png", label: "PNG" },
            { value: "webp", label: "WebP" },
          ]}
        />
      </PanelGroup>

      <PanelResult>
        <p className="text-xs text-pretty text-muted-foreground">{t.privacyNote}</p>
        {exporting ? (
          <WorkingButton className="w-full" label={t.exporting} />
        ) : (
          <MainButton size="lg" className="w-full" disabled={!ready} onClick={onDownload}>
            <DownloadIcon />
            {t.download}
          </MainButton>
        )}
        <div aria-live="polite" className="grid gap-1 text-xs text-pretty text-muted-foreground tabular-nums empty:hidden">
          {failed && <p className="text-destructive">{t.failed}</p>}
          {exported && <p>{t.saved(formatBytes(exported.size, locale))}</p>}
          {exported?.reduced && (
            <p>{t.reduced(formatNumber(exported.reduced.width, locale), formatNumber(exported.reduced.height, locale))}</p>
          )}
        </div>
        {exported && <ContinueWith className="w-full justify-center" files={() => [exported.file]} />}
      </PanelResult>
    </>
  );
}

function detectingNow(stage: DetectStage, texts: { downloading: string; preparing: string; detecting: string }): Busy {
  if (stage.state === "downloading") return { label: texts.downloading, value: stage.total > 0 ? stage.loaded / stage.total : null };
  return { label: stage.state === "preparing" ? texts.preparing : texts.detecting, value: null };
}

function DetectCover({ lang, stage: current }: { lang: Lang; stage: DetectStage }) {
  const t = useMessages().tools["photo-blur"].ui;
  if (current.state === "detecting") return <Working className={stageCover} title={t.detectingFaces} />;
  return <ModelWorking lang={lang} model={current} className={stageCover} />;
}

function initialFormat(file: File): ImageFormat {
  return formatOfType(file.type) ?? "jpeg";
}

export default function PhotoBlur({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const texts = messages.tools["photo-blur"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);

  const [file, setFile] = useState<File | null>(null);
  const [history, dispatch] = useReducer(historyReducer, emptyHistory);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [look, setLook] = useState<Look>({ mode: "blur", strength: 55, color: "#111111" });
  const [format, setFormat] = useState<ImageFormat>("jpeg");
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exported, setExported] = useState<Exported | null>(null);
  const [detecting, setDetecting] = useState<DetectStage | null>(null);
  const [faceMessage, setFaceMessage] = useState<string | null>(null);

  const picture = useDecodedImage(file);
  const ready = picture?.status === "ready" ? picture : null;
  const { regions } = history;
  const selected = regions.find((region) => region.id === selectedId) ?? null;
  const shown: Look = selected ? { mode: selected.mode, strength: selected.strength, color: selected.color } : look;

  function changed() {
    setExported(null);
    setFailed(false);
  }

  function commit(step: Step, mode: Change = "commit") {
    dispatch({ type: mode, step });
    changed();
  }

  function undo() {
    dispatch({ type: "undo" });
    changed();
  }

  function redo() {
    dispatch({ type: "redo" });
    changed();
  }

  function remove(id: string) {
    commit(removeRegion(id));
    if (id === selectedId) setSelectedId(null);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (!selected) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(selected.id);
    } else if (event.key === "Escape") {
      setSelectedId(null);
      if (target instanceof HTMLElement && target.closest("[data-zone]")) target.blur();
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  useEffect(() => {
    if (selectedId && !regions.some((region) => region.id === selectedId)) setSelectedId(null);
  }, [regions, selectedId]);

  function openFiles(files: File[]) {
    const chosen = files[0];
    if (!chosen) return;
    setFile(chosen);
    dispatch({ type: "reset" });
    setSelectedId(null);
    setFocusId(null);
    setFaceMessage(null);
    setFormat(initialFormat(chosen));
    changed();
  }

  function close() {
    setFile(null);
    dispatch({ type: "reset" });
    setSelectedId(null);
    setFaceMessage(null);
    changed();
  }

  function addBox(box: Box) {
    const added: RedactRegion = { id: crypto.randomUUID(), ...look, ...box };
    commit((current) => [...current, added]);
    setSelectedId(added.id);
    setFocusId(added.id);
  }

  function place(id: string, box: Box, change: Change) {
    commit(placeRegion(id, box), change);
  }

  function restyle(change: Partial<Look>, mode: Change) {
    setLook((current) => ({ ...current, ...change }));
    if (selected) commit(restyleRegion(selected.id, change), mode);
  }

  function clearAll() {
    commit(() => []);
    setSelectedId(null);
  }

  async function detectFaces() {
    if (!ready) return;
    setDetecting({ state: "detecting" });
    setFaceMessage(null);
    let shown = -1;
    try {
      const faces = await detectFacesInImage(ready.bitmap, (next) => {
        if (next.state === "downloading") {
          const step = next.total > 0 ? Math.floor((next.loaded / next.total) * 200) : 0;
          if (step === shown) return;
          shown = step;
        }
        setDetecting(next);
      });
      if (faces.length === 0) {
        setFaceMessage(t.noFaces);
        return;
      }
      const added = faceRegions(faces, ready.bitmap, look);
      commit((current) => [...current, ...added]);
      setFaceMessage(t.facesFound(added.length));
    } catch {
      setFaceMessage(t.noFaces);
    } finally {
      setDetecting(null);
    }
  }

  async function handleDownload() {
    if (!file || !ready) return;
    setExporting(true);
    setFailed(false);
    try {
      await afterPaint();
      const result = await redactedImage(ready.bitmap, regions, format);
      const name = redactedFileName(file.name, imageFormats[result.format].extension, texts.suffix);
      const output = new File([result.blob], name, { type: result.blob.type });
      saveBlob(output, name);
      setExported({ file: output, size: result.blob.size, reduced: result.reduced });
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  if (!file) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" onFiles={openFiles} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={
            ready
              ? `${formatNumber(ready.bitmap.width, locale)} × ${formatNumber(ready.bitmap.height, locale)} · ${t.areasCount(regions.length)}`
              : formatBytes(file.size, locale)
          }
        >
          <Tip label={t.undo} shortcut="mod+z">
            <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={history.past.length === 0} onClick={undo}>
              <Undo2Icon />
            </Button>
          </Tip>
          <Tip label={t.redo} shortcut="mod+shift+z">
            <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={history.future.length === 0} onClick={redo}>
              <Redo2Icon />
            </Button>
          </Tip>
          <Button variant="ghost" size="icon-sm" aria-label={t.close} onClick={close}>
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" compact onFiles={openFiles} />
        </CanvasBar>

        {picture?.status === "unreadable" && <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>}
        {picture?.status === "loading" && (
          <div className={stage}>
            <div
              role="status"
              aria-label={t.loading}
              style={fitStage(4 / 3)}
              className="animate-pulse rounded-md bg-muted motion-reduce:animate-none"
            />
          </div>
        )}
        {ready && (
          <div className="contents [--stage-h:calc(100dvh-13.75rem)] md:[--stage-h:calc(100dvh-11.5rem)]">
            <Stage
              picture={ready}
              regions={regions}
              look={look}
              selectedId={selectedId}
              focusId={focusId}
              cover={detecting && <DetectCover lang={lang} stage={detecting} />}
              onSelect={setSelectedId}
              onDraw={addBox}
              onPlace={place}
              onRemove={remove}
            />
            <p className="text-center text-xs text-pretty text-muted-foreground">{t.dragHint}</p>
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <EffectControls look={shown} onChange={restyle} />
        <AreaControls
          canDetect={ready !== null}
          detecting={
            detecting &&
            detectingNow(detecting, {
              downloading: messages.components.modelStatus.downloading,
              preparing: messages.components.modelStatus.preparing,
              detecting: t.detectingFaces,
            })
          }
          message={faceMessage}
          selected={selected !== null}
          hasRegions={regions.length > 0}
          onDetect={detectFaces}
          onDelete={() => selected && remove(selected.id)}
          onClear={clearAll}
        />
        <ExportControls
          format={format}
          ready={ready !== null}
          exporting={exporting}
          failed={failed}
          exported={exported}
          locale={locale}
          onFormat={(next) => {
            setFormat(next);
            changed();
          }}
          onDownload={handleDownload}
        />
      </Panel>
    </Workspace>
  );
}
