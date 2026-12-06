import { cn } from "cn";
import { DownloadIcon, ImageOffIcon, Redo2Icon, ScanFaceIcon, Trash2Icon, Undo2Icon, XIcon } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import {
  applyRedactionsToCanvas,
  type ExportFormat,
  mimeForFormat,
  normalizeBox,
  redactedFileName,
  type RedactMode,
  type RedactRegion,
} from "./logic";

type DraftBox = { startX: number; startY: number; endX: number; endY: number };

type DetectedFace = { boundingBox: { x: number; y: number; width: number; height: number } };
type FaceDetectorCtor = new (options?: { fastMode?: boolean }) => {
  detect(image: ImageBitmapSource): Promise<DetectedFace[]>;
};

const solidColors = ["#111111", "#ffffff", "#dc2626"];
const noSubscription = () => () => {};

function useFaceDetectorAvailable() {
  return useSyncExternalStore(
    noSubscription,
    () => typeof window !== "undefined" && "FaceDetector" in window,
    () => false,
  );
}

type Box = ReturnType<typeof normalizeBox>;
type Look = Pick<RedactRegion, "mode" | "strength" | "color">;
type Exported = { file: File; size: number };

function faceRegions(faces: DetectedFace[], image: HTMLImageElement, look: Look): RedactRegion[] {
  const w = Math.max(1, image.naturalWidth);
  const h = Math.max(1, image.naturalHeight);
  return faces.map((face) => {
    const padX = face.boundingBox.width * 0.12;
    const padY = face.boundingBox.height * 0.14;
    const box = normalizeBox(
      (face.boundingBox.x - padX) / w,
      (face.boundingBox.y - padY) / h,
      (face.boundingBox.x + face.boundingBox.width + padX) / w,
      (face.boundingBox.y + face.boundingBox.height + padY) / h,
    );
    return {
      id: crypto.randomUUID(),
      mode: look.mode,
      ...box,
      strength: look.strength,
      color: look.color,
    };
  });
}

async function redactedBlob(image: HTMLImageElement, regions: RedactRegion[], mime: string, quality: number | undefined) {
  const outCanvas = document.createElement("canvas");
  outCanvas.width = image.naturalWidth;
  outCanvas.height = image.naturalHeight;
  const ctx = outCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas unavailable");
  applyRedactionsToCanvas(ctx, image, outCanvas.width, outCanvas.height, regions);
  const blob = await new Promise<Blob | null>((resolve) => outCanvas.toBlob(resolve, mime, quality));
  outCanvas.width = 0;
  outCanvas.height = 0;
  return blob;
}

function useLoadedImage(url: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      setImage(img);
      setUnreadable(false);
    };
    img.onerror = () => {
      if (!active) return;
      setImage(null);
      setUnreadable(true);
    };
    img.src = url;
    return () => {
      active = false;
    };
  }, [url]);

  return { image, unreadable, setUnreadable };
}

function Preview({
  image,
  unreadable,
  regions,
  draft,
  mode,
  strength,
  color,
  selectedId,
  onDraft,
  onDraw,
  onSelect,
}: {
  image: HTMLImageElement | null;
  unreadable: boolean;
  regions: RedactRegion[];
  draft: DraftBox | null;
  mode: RedactMode;
  strength: number;
  color: string;
  selectedId: string | null;
  onDraft: (draft: DraftBox | null) => void;
  onDraw: (box: Box) => void;
  onSelect: (region: RedactRegion | null) => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<DraftBox | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const maxPreview = 1400;
    const scale = Math.min(1, maxPreview / Math.max(1, image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const previewRegions = draft
      ? [
          ...regions,
          {
            id: "__draft__",
            mode,
            ...normalizeBox(draft.startX, draft.startY, draft.endX, draft.endY),
            strength,
            color,
          },
        ]
      : regions;
    applyRedactionsToCanvas(ctx, image, width, height, previewRegions);
  }, [image, regions, draft, mode, strength, color]);

  function pointerPoint(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !image) return;
    const pt = pointerPoint(event);
    onSelect(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    const next: DraftBox = { startX: pt.x, startY: pt.y, endX: pt.x, endY: pt.y };
    draftRef.current = next;
    onDraft(next);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = draftRef.current;
    if (!current) return;
    const pt = pointerPoint(event);
    const next: DraftBox = { ...current, endX: pt.x, endY: pt.y };
    draftRef.current = next;
    onDraft(next);
  }

  function handlePointerUp() {
    const current = draftRef.current;
    if (!current) return;
    draftRef.current = null;
    onDraft(null);
    const box = normalizeBox(current.startX, current.startY, current.endX, current.endY);
    if (box.width < 0.015 || box.height < 0.015) return;
    onDraw(box);
  }

  if (unreadable) {
    return (
      <div className="grid min-h-[min(55dvh,26rem)] flex-1 place-content-center justify-items-center gap-3 text-center">
        <ImageOffIcon className="size-8 stroke-[1.5] text-muted-foreground" />
        <p className="text-sm text-destructive">{t.unreadable}</p>
      </div>
    );
  }

  const ratio = image ? image.naturalWidth / Math.max(1, image.naturalHeight) : 4 / 3;
  const draftBox = draft ? normalizeBox(draft.startX, draft.startY, draft.endX, draft.endY) : null;

  return (
    <div className="relative grid min-h-[min(55dvh,28rem)] flex-1 place-items-center [container-type:size]">
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
        className="relative cursor-crosshair overflow-hidden rounded-md bg-card shadow-[0_1px_3px_oklch(0_0_0/12%)] select-none touch-none"
      >
        <canvas ref={canvasRef} className="pointer-events-none block size-full" />
        {regions.map((region) => {
          const isSelected = region.id === selectedId;
          return (
            <button
              key={region.id}
              type="button"
              aria-label={t.areaLabel}
              onPointerDown={(event) => {
                event.stopPropagation();
                onSelect(region);
              }}
              style={{
                left: `${region.x * 100}%`,
                top: `${region.y * 100}%`,
                width: `${region.width * 100}%`,
                height: `${region.height * 100}%`,
              }}
              className={cn(
                "absolute rounded-xs transition-shadow",
                isSelected
                  ? "ring-2 ring-brand ring-offset-1"
                  : "hover:ring-1 hover:ring-white/80 hover:ring-offset-1",
              )}
            />
          );
        })}
        {draftBox && (
          <div
            aria-hidden
            style={{
              left: `${draftBox.x * 100}%`,
              top: `${draftBox.y * 100}%`,
              width: `${draftBox.width * 100}%`,
              height: `${draftBox.height * 100}%`,
            }}
            className="pointer-events-none absolute rounded-xs border-2 border-dashed border-brand bg-brand/10"
          />
        )}
      </div>
    </div>
  );
}

function EffectControls({
  mode,
  strength,
  color,
  onMode,
  onStrength,
  onColor,
}: {
  mode: RedactMode;
  strength: number;
  color: string;
  onMode: (mode: RedactMode) => void;
  onStrength: (strength: number) => void;
  onColor: (color: string) => void;
}) {
  const t = useMessages().tools["photo-blur"].ui;
  const id = useId();
  return (
    <>
      <PanelGroup label={t.effect} labelId={`${id}-mode`}>
        <SegmentedControl
          aria-labelledby={`${id}-mode`}
          value={mode}
          onValueChange={onMode}
          options={[
            { value: "blur", label: t.modes.blur },
            { value: "pixelate", label: t.modes.pixelate },
            { value: "solid", label: t.modes.solid },
          ]}
        />
      </PanelGroup>

      {mode !== "solid" ? (
        <PanelGroup label={t.strength} labelId={`${id}-strength`} value={`${strength} %`}>
          <Slider
            aria-labelledby={`${id}-strength`}
            min={15}
            max={100}
            step={5}
            value={[strength]}
            onValueChange={(value) => onStrength(Array.isArray(value) ? value[0] : value)}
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
                aria-pressed={color === swatch}
                onClick={() => onColor(swatch)}
                className={cn(
                  "size-7 rounded-full border transition-transform",
                  color === swatch ? "scale-110 ring-2 ring-foreground ring-offset-2" : "hover:scale-105",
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
  detecting: boolean;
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
          <Button variant="outline" size="sm" disabled={detecting} onClick={onDetect} className="w-full gap-1.5">
            <ScanFaceIcon className="size-4" />
            {detecting ? t.detectingFaces : t.detectFaces}
          </Button>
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
  exported,
  locale,
  onFormat,
  onDownload,
}: {
  format: ExportFormat;
  ready: boolean;
  exporting: boolean;
  exported: Exported | null;
  locale: string;
  onFormat: (format: ExportFormat) => void;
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
        <Button size="lg" className="w-full" disabled={!ready || exporting} onClick={onDownload}>
          <DownloadIcon />
          {exporting ? t.exporting : t.download}
        </Button>
        {exported && (
          <>
            <p aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
              {t.saved(formatBytes(exported.size, locale))}
            </p>
            <ContinueWith className="w-full justify-center" files={() => [exported.file]} />
          </>
        )}
      </PanelResult>
    </>
  );
}

export default function PhotoBlur({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["photo-blur"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);

  const [file, setFile] = useState<File | null>(null);
  const [regions, setRegions] = useState<RedactRegion[]>([]);
  const [history, setHistory] = useState<RedactRegion[][]>([]);
  const [future, setFuture] = useState<RedactRegion[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<RedactMode>("blur");
  const [strength, setStrength] = useState(55);
  const [solidColor, setSolidColor] = useState("#111111");
  const [format, setFormat] = useState<ExportFormat>("jpeg");
  const [draft, setDraft] = useState<DraftBox | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<Exported | null>(null);
  const faceDetectorAvailable = useFaceDetectorAvailable();
  const [detectingFaces, setDetectingFaces] = useState(false);
  const [faceMessage, setFaceMessage] = useState<string | null>(null);

  const fileUrl = useObjectUrl(file);
  const { image: loadedImage, unreadable, setUnreadable } = useLoadedImage(fileUrl);

  const commit = useCallback(
    (next: RedactRegion[]) => {
      setHistory((prev) => [...prev.slice(-39), regions]);
      setFuture([]);
      setRegions(next);
      setExported(null);
      setFaceMessage(null);
    },
    [regions],
  );

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [regions, ...prev.slice(0, 39)]);
    setRegions(last);
    setSelectedId(null);
    setExported(null);
  }, [history, regions]);

  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    setFuture((prev) => prev.slice(1));
    setHistory((prev) => [...prev.slice(-39), regions]);
    setRegions(next);
    setSelectedId(null);
    setExported(null);
  }, [future, regions]);

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    commit(regions.filter((region) => region.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, regions, commit]);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
      event.preventDefault();
      removeSelected();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openFiles(files: File[]) {
    const chosen = files[0];
    if (!chosen) return;
    setFile(chosen);
    setRegions([]);
    setHistory([]);
    setFuture([]);
    setSelectedId(null);
    setDraft(null);
    setExported(null);
    setUnreadable(false);
    setFaceMessage(null);
    setFormat(chosen.type === "image/png" ? "png" : chosen.type === "image/webp" ? "webp" : "jpeg");
  }

  function select(region: RedactRegion | null) {
    setSelectedId(region?.id ?? null);
    if (!region) return;
    setMode(region.mode);
    setStrength(region.strength);
    if (region.color) setSolidColor(region.color);
  }

  function addBox(box: Box) {
    const added: RedactRegion = {
      id: crypto.randomUUID(),
      mode,
      ...box,
      strength,
      color: solidColor,
    };
    commit([...regions, added]);
    setSelectedId(added.id);
  }

  function clearAll() {
    commit([]);
    setSelectedId(null);
  }

  async function detectFaces() {
    if (!loadedImage || !faceDetectorAvailable) return;
    setDetectingFaces(true);
    setFaceMessage(null);
    try {
      const Detector = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
      if (!Detector) return;
      const detector = new Detector({ fastMode: true });
      const faces = await detector.detect(loadedImage);
      if (faces.length === 0) {
        setFaceMessage(t.noFaces);
        return;
      }
      const added = faceRegions(faces, loadedImage, { mode, strength, color: solidColor });
      commit([...regions, ...added]);
      setFaceMessage(t.facesFound(added.length));
    } catch {
      setFaceMessage(t.noFaces);
    } finally {
      setDetectingFaces(false);
    }
  }

  async function handleDownload() {
    if (!file || !loadedImage) return;
    setExporting(true);
    try {
      const mime = mimeForFormat(format);
      const blob = await redactedBlob(loadedImage, regions, mime, format === "png" ? undefined : 0.92);
      if (!blob) return;
      const outName = redactedFileName(file.name, format, texts.suffix);
      const outFile = new File([blob], outName, { type: mime });
      saveBlob(outFile, outName);
      setExported({ file: outFile, size: blob.size });
    } finally {
      setExporting(false);
    }
  }

  function updateMode(nextMode: RedactMode) {
    setMode(nextMode);
    if (!selectedId) return;
    setRegions((current) => current.map((r) => (r.id === selectedId ? { ...r, mode: nextMode } : r)));
    setExported(null);
  }

  function updateStrength(nextStrength: number) {
    setStrength(nextStrength);
    if (!selectedId) return;
    setRegions((current) => current.map((r) => (r.id === selectedId ? { ...r, strength: nextStrength } : r)));
    setExported(null);
  }

  function updateColor(nextColor: string) {
    setSolidColor(nextColor);
    if (!selectedId) return;
    setRegions((current) => current.map((r) => (r.id === selectedId ? { ...r, color: nextColor } : r)));
    setExported(null);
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
            loadedImage
              ? `${loadedImage.naturalWidth} × ${loadedImage.naturalHeight} · ${t.areasCount(regions.length)}`
              : formatBytes(file.size, locale)
          }
        >
          <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={history.length === 0} onClick={undo}>
            <Undo2Icon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={future.length === 0} onClick={redo}>
            <Redo2Icon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.close}
            onClick={() => {
              setFile(null);
              setRegions([]);
              setExported(null);
            }}
          >
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" compact onFiles={openFiles} />
        </CanvasBar>

        <Preview
          image={loadedImage}
          unreadable={unreadable}
          regions={regions}
          draft={draft}
          mode={mode}
          strength={strength}
          color={solidColor}
          selectedId={selectedId}
          onDraft={setDraft}
          onDraw={addBox}
          onSelect={select}
        />
        <p className="text-center text-xs text-muted-foreground">{t.dragHint}</p>
      </Canvas>

      <Panel aria-label={texts.name}>
        <EffectControls
          mode={mode}
          strength={strength}
          color={solidColor}
          onMode={updateMode}
          onStrength={updateStrength}
          onColor={updateColor}
        />
        <AreaControls
          canDetect={faceDetectorAvailable && loadedImage !== null}
          detecting={detectingFaces}
          message={faceMessage}
          selected={selectedId !== null}
          hasRegions={regions.length > 0}
          onDetect={detectFaces}
          onDelete={removeSelected}
          onClear={clearAll}
        />
        <ExportControls
          format={format}
          ready={loadedImage !== null}
          exporting={exporting}
          exported={exported}
          locale={locale}
          onFormat={setFormat}
          onDownload={handleDownload}
        />
      </Panel>
    </Workspace>
  );
}
