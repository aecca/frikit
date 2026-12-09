import { cn } from "cn";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { ArrowLeftIcon, ArrowRightIcon, DownloadIcon, ImageOffIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { decodeImage, encodeCanvas, fitWithin, type ImageFormat, imageFormats, paint, UnsupportedFormatError } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { checkers } from "~/lib/stage";
import {
  autoColumns,
  defaultFormat,
  drawMergedCanvas,
  fillFor,
  hasTransparency,
  type MergeBackground,
  type MergeLayout,
  type MergePlan,
  planMerge,
  scaleLayout,
} from "./logic";

type Item = {
  id: string;
  file: File;
  status: "loading" | "ready" | "broken";
  width: number;
  height: number;
  transparent: boolean;
  preview?: HTMLCanvasElement;
  thumb?: string;
};
type Ready = Item & { status: "ready"; preview: HTMLCanvasElement };
type Exported = { file: File; size: number };

const previewSide = 1400;

function isReady(item: Item): item is Ready {
  return item.status === "ready" && item.preview !== undefined;
}

async function readImage(file: File) {
  const bitmap = await decodeImage(file);
  try {
    const size = fitWithin(bitmap.width, bitmap.height, previewSide, previewSide);
    const preview = paint(bitmap, size.width, size.height);
    const opaque = file.type === "image/jpeg";
    const pixels = opaque ? null : preview.getContext("2d")?.getImageData(0, 0, preview.width, preview.height).data;
    return { preview, width: bitmap.width, height: bitmap.height, transparent: pixels ? hasTransparency(pixels) : false };
  } finally {
    bitmap.close();
  }
}

async function encodeMerged(canvas: HTMLCanvasElement, format: ImageFormat) {
  try {
    return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? 0.92 : undefined), format };
  } catch (error) {
    if (!(error instanceof UnsupportedFormatError)) throw error;
    return { blob: await encodeCanvas(canvas, "png"), format: "png" as const };
  }
}

async function renderMerged(items: Ready[], plan: MergePlan, fill: string | null, format: ImageFormat) {
  const canvas = document.createElement("canvas");
  canvas.width = plan.width;
  canvas.height = plan.height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    drawMergedCanvas(ctx, [], plan, fill);
    for (const [index, item] of items.entries()) {
      const rect = plan.placements[index];
      const bitmap = await decodeImage(item.file);
      try {
        ctx.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height);
      } finally {
        bitmap.close();
      }
    }
    return await encodeMerged(canvas, format);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function useImages(onChange: () => void) {
  const [items, setItems] = useState<Item[]>([]);
  const previews = usePreviews();
  const alive = useRef(true);
  const removed = useRef(new Set<string>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function update(id: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    const added: Item[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: "loading",
      width: 0,
      height: 0,
      transparent: false,
      thumb: previews.direct(file),
    }));
    setItems((current) => [...current, ...added]);
    onChange();
    await mapLimit(added, 2, async (item) => {
      if (!alive.current || removed.current.has(item.id)) return;
      try {
        const read = await readImage(item.file);
        if (!alive.current || removed.current.has(item.id)) {
          read.preview.width = 0;
          return;
        }
        const thumb = item.thumb ?? (isHeif(item.file) ? previews.track(await encodeCanvas(read.preview, "jpeg", 0.85)) : undefined);
        update(item.id, { status: "ready", ...read, thumb });
      } catch {
        update(item.id, { status: "broken" });
      }
    });
  }

  function remove(item: Item) {
    removed.current.add(item.id);
    previews.release(item.thumb);
    if (item.preview) item.preview.width = 0;
    setItems((current) => current.filter((other) => other.id !== item.id));
    onChange();
  }

  function move(index: number, delta: -1 | 1) {
    setItems((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    onChange();
  }

  return { items, add, remove, move };
}

export default function ImageMerge({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-merge"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [layout, setLayout] = useState<MergeLayout>("horizontal");
  const [matchSide, setMatchSide] = useState(true);
  const [gap, setGap] = useState(16);
  const [padding, setPadding] = useState(16);
  const [columns, setColumns] = useState<number | null>(null);
  const [background, setBackground] = useState<MergeBackground>("white");
  const [chosenFormat, setChosenFormat] = useState<ImageFormat | null>(null);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [exported, setExported] = useState<Exported | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { items, add, remove, move } = useImages(reset);

  const ready = useMemo(() => items.filter(isReady), [items]);
  const broken = items.filter((item) => item.status === "broken");
  const loading = items.some((item) => item.status === "loading");
  const brokenNames = new Intl.ListFormat(locale, { type: "conjunction" }).format(broken.map((item) => item.file.name));
  const transparent = ready.some((item) => item.transparent);
  const format = chosenFormat ?? defaultFormat(transparent, background);
  const fill = fillFor(background, format);
  const cols = Math.min(Math.max(1, ready.length), columns ?? autoColumns(ready.length));

  const plan = useMemo(
    () =>
      planMerge(
        ready.map((item) => ({ width: item.width, height: item.height })),
        { layout, gap, padding, matchSide, columns: cols },
      ),
    [ready, layout, gap, padding, matchSide, cols],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || plan.width === 0) return;
    const scale = Math.min(1, previewSide / Math.max(plan.width, plan.height));
    const width = Math.max(1, Math.round(plan.width * scale));
    const height = Math.max(1, Math.round(plan.height * scale));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawMergedCanvas(
      ctx,
      ready.map((item) => item.preview),
      scaleLayout(plan, scale, width, height),
      fill,
    );
  }, [ready, plan, fill]);

  function reset() {
    setExported(null);
    setFailed(false);
  }

  function choose<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      reset();
    };
  }

  async function handleDownload() {
    if (ready.length === 0 || plan.width === 0) return;
    setExporting(true);
    setFailed(false);
    try {
      await afterPaint();
      const result = await renderMerged(ready, plan, fill, format);
      const fileName = `${t.fileName}.${imageFormats[result.format].extension}`;
      const file = new File([result.blob], fileName, { type: result.blob.type });
      saveBlob(file, fileName);
      setExported({ file, size: result.blob.size });
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  const size = `${formatNumber(plan.width, locale)} × ${formatNumber(plan.height, locale)} px`;

  return (
    <Workspace>
      <Canvas aria-label={texts.name}>
        <CanvasBar title={t.count(ready.length)} meta={plan.width > 0 ? size : undefined}>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>

        <div className="grid flex-1 place-items-center">
          {ready.length > 0 ? (
            <div className={cn("overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", checkers)}>
              <canvas ref={canvasRef} className="block max-h-(--stage-h) max-w-full" />
            </div>
          ) : (
            loading && <div role="status" aria-label={t.reading} className="aspect-4/3 w-full max-w-md animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
          )}
        </div>

        {broken.length > 0 && (
          <p role="alert" className="text-sm text-pretty text-destructive">
            {t.unreadable(broken.length, brokenNames)}
          </p>
        )}

        <ul data-strip="" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {items.map((item, index) => (
            <li key={item.id} title={item.file.name} className="flex shrink-0 flex-col items-center gap-1 rounded-lg border bg-card p-1.5">
              {item.status === "broken" ? (
                <span className="grid size-16 place-items-center rounded-sm bg-muted text-muted-foreground">
                  <ImageOffIcon role="img" aria-label={t.brokenItem(item.file.name)} className="size-5 stroke-[1.5]" />
                </span>
              ) : item.thumb ? (
                <img src={item.thumb} alt={item.file.name} className="size-16 rounded-sm object-cover" />
              ) : (
                <span className="size-16 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
              )}
              <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon-xs" aria-label={`${t.moveLeft}: ${item.file.name}`} disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowLeftIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${t.moveRight}: ${item.file.name}`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowRightIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${t.remove}: ${item.file.name}`}
                  onClick={() => remove(item)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.direction} labelId={`${id}-layout`}>
          <SegmentedControl
            aria-labelledby={`${id}-layout`}
            value={layout}
            onValueChange={choose(setLayout)}
            options={[
              { value: "horizontal", label: t.layouts.horizontal },
              { value: "vertical", label: t.layouts.vertical },
              { value: "grid", label: t.layouts.grid },
            ]}
          />
          <Label className="flex w-fit items-center gap-2 pt-1 text-sm font-normal">
            <Checkbox checked={matchSide} onCheckedChange={(checked) => choose(setMatchSide)(checked === true)} />
            {t.matchSize}
          </Label>
        </PanelGroup>

        {layout === "grid" && ready.length > 1 && (
          <PanelGroup label={t.columns} labelId={`${id}-cols`} value={cols}>
            <Slider
              aria-labelledby={`${id}-cols`}
              min={1}
              max={ready.length}
              step={1}
              value={[cols]}
              onValueChange={(v) => choose(setColumns)(Array.isArray(v) ? v[0] : v)}
              className="flex h-8 items-center"
            />
          </PanelGroup>
        )}

        <PanelGroup label={t.gap} labelId={`${id}-gap`} value={`${gap} px`}>
          <Slider
            aria-labelledby={`${id}-gap`}
            min={0}
            max={48}
            step={4}
            value={[gap]}
            onValueChange={(v) => choose(setGap)(Array.isArray(v) ? v[0] : v)}
            className="flex h-8 items-center"
          />
        </PanelGroup>

        <PanelGroup label={t.padding} labelId={`${id}-pad`} value={`${padding} px`}>
          <Slider
            aria-labelledby={`${id}-pad`}
            min={0}
            max={48}
            step={4}
            value={[padding]}
            onValueChange={(v) => choose(setPadding)(Array.isArray(v) ? v[0] : v)}
            className="flex h-8 items-center"
          />
        </PanelGroup>

        <PanelGroup label={t.background} labelId={`${id}-bg`}>
          <SegmentedControl
            aria-labelledby={`${id}-bg`}
            value={background}
            onValueChange={choose(setBackground)}
            options={[
              { value: "white", label: t.backgrounds.white },
              { value: "transparent", label: t.backgrounds.transparent },
              { value: "black", label: t.backgrounds.black },
            ]}
          />
        </PanelGroup>

        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={format}
            onValueChange={choose(setChosenFormat)}
            options={[
              { value: "jpeg", label: "JPG" },
              { value: "png", label: "PNG" },
              { value: "webp", label: "WebP" },
            ]}
          />
          {format === "jpeg" && background === "transparent" && <p className="text-xs text-pretty text-muted-foreground">{t.jpegOpaque}</p>}
        </PanelGroup>

        <PanelResult>
          <div aria-live="polite" className="grid gap-1 text-sm text-pretty text-muted-foreground tabular-nums">
            {loading && <p>{t.reading}</p>}
            {!loading && plan.width > 0 && <p>{size}</p>}
            {!loading && plan.reduced && (
              <p className="text-xs">
                {t.reduced(`${formatNumber(plan.full.width, locale)} × ${formatNumber(plan.full.height, locale)} px`)}
              </p>
            )}
            {failed && <p className="text-xs text-destructive">{t.failed}</p>}
            {exported && <p className="text-xs">{t.saved(formatBytes(exported.size, locale))}</p>}
          </div>
          {exporting ? (
            <WorkingButton className="w-full" label={t.exporting} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={loading || ready.length === 0} onClick={handleDownload}>
              <DownloadIcon />
              {t.download}
            </MainButton>
          )}
          {exported && <ContinueWith className="w-full justify-center" files={() => [exported.file]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
