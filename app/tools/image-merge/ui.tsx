import { ArrowLeftIcon, ArrowRightIcon, DownloadIcon, Trash2Icon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  computeMergeLayout,
  drawMergedCanvas,
  type MergeBackground,
  mergeExtension,
  type MergeFormat,
  type MergeLayout,
  mergeMime,
} from "./logic";

type LoadedItem = {
  id: string;
  file: File;
  url: string;
  image: HTMLImageElement;
  width: number;
  height: number;
};

const checkers = "bg-[repeating-conic-gradient(oklch(0_0_0/6%)_0_25%,transparent_0_50%)] bg-size-[16px_16px]";

function loadImage(file: File, url: string): Promise<LoadedItem | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ id: crypto.randomUUID(), file, url, image: img, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function ImageMerge({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-merge"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<LoadedItem[]>([]);
  const [layout, setLayout] = useState<MergeLayout>("horizontal");
  const [matchSide, setMatchSide] = useState(true);
  const [gap, setGap] = useState(16);
  const [padding, setPadding] = useState(16);
  const [background, setBackground] = useState<MergeBackground>("white");
  const [format, setFormat] = useState<MergeFormat>("png");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<{ file: File; size: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previews = usePreviews();

  const computed = useMemo(
    () =>
      computeMergeLayout(
        items.map((item) => ({ width: item.width, height: item.height })),
        layout,
        gap,
        padding,
        matchSide,
      ),
    [items, layout, gap, padding, matchSide],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || items.length === 0 || computed.width === 0 || computed.height === 0) return;
    const maxPreview = 1400;
    const scale = Math.min(1, maxPreview / Math.max(computed.width, computed.height));
    const pw = Math.max(1, Math.round(computed.width * scale));
    const ph = Math.max(1, Math.round(computed.height * scale));
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scaledLayout = {
      width: pw,
      height: ph,
      placements: computed.placements.map((p) => ({
        x: Math.round(p.x * scale),
        y: Math.round(p.y * scale),
        width: Math.max(1, Math.round(p.width * scale)),
        height: Math.max(1, Math.round(p.height * scale)),
      })),
    };
    drawMergedCanvas(ctx, items, scaledLayout, background, format);
  }, [items, computed, background, format]);

  async function addFiles(files: File[]) {
    const results = await Promise.all(
      files.map(async (file) => {
        const url = previews.track(file);
        const item = await loadImage(file, url);
        if (!item) previews.release(url);
        return item;
      }),
    );
    const loaded = results.filter((item): item is LoadedItem => item !== null);
    if (loaded.length === 0) return;
    setItems((current) => [...current, ...loaded]);
    setExported(null);
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((current) => {
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setExported(null);
  }

  function remove(targetId: string) {
    const found = items.find((item) => item.id === targetId);
    if (found) previews.release(found.url);
    setItems((current) => current.filter((item) => item.id !== targetId));
    setExported(null);
  }

  async function handleDownload() {
    if (items.length === 0 || computed.width === 0) return;
    setExporting(true);
    try {
      const out = document.createElement("canvas");
      out.width = computed.width;
      out.height = computed.height;
      const ctx = out.getContext("2d");
      if (!ctx) return;
      drawMergedCanvas(ctx, items, computed, background, format);
      const mime = mergeMime(format);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, format === "png" ? undefined : 0.92));
      out.width = 0;
      out.height = 0;
      if (!blob) return;
      const fileName = `${t.fileName}.${mergeExtension(format)}`;
      const file = new File([blob], fileName, { type: mime });
      saveBlob(file, fileName);
      setExported({ file, size: blob.size });
    } finally {
      setExporting(false);
    }
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={addFiles} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name}>
        <CanvasBar
          title={t.count(items.length)}
          meta={`${formatNumber(computed.width, locale)} × ${formatNumber(computed.height, locale)} px`}
        >
          <FileDrop lang={lang} kind="image" multiple compact onFiles={addFiles} />
        </CanvasBar>

        <div className="grid min-h-[min(52dvh,24rem)] flex-1 place-items-center overflow-hidden rounded-lg bg-background/60 p-4">
          <div className={`overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)] ${checkers}`}>
            <canvas ref={canvasRef} className="block max-h-[min(58dvh,28rem)] max-w-full" />
          </div>
        </div>

        <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {items.map((item, index) => (
            <li key={item.id} className="flex shrink-0 flex-col items-center gap-1 rounded-lg border bg-card p-1.5">
              <img src={item.url} alt={item.file.name} className="size-16 rounded-sm object-cover" />
              <div className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t.moveLeft}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowLeftIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t.moveRight}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowRightIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${t.remove}: ${item.file.name}`}
                  onClick={() => remove(item.id)}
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
            onValueChange={(next) => {
              setLayout(next);
              setExported(null);
            }}
            options={[
              { value: "horizontal", label: t.layouts.horizontal },
              { value: "vertical", label: t.layouts.vertical },
              { value: "grid", label: t.layouts.grid },
            ]}
          />
          <Label className="flex w-fit items-center gap-2 pt-1 text-sm font-normal">
            <Checkbox
              checked={matchSide}
              onCheckedChange={(checked) => {
                setMatchSide(checked === true);
                setExported(null);
              }}
            />
            {t.matchSize}
          </Label>
        </PanelGroup>

        <PanelGroup label={t.gap} labelId={`${id}-gap`} value={`${gap} px`}>
          <Slider
            aria-labelledby={`${id}-gap`}
            min={0}
            max={48}
            step={4}
            value={[gap]}
            onValueChange={(v) => {
              setGap(Array.isArray(v) ? v[0] : v);
              setExported(null);
            }}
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
            onValueChange={(v) => {
              setPadding(Array.isArray(v) ? v[0] : v);
              setExported(null);
            }}
            className="flex h-8 items-center"
          />
        </PanelGroup>

        <PanelGroup label={t.background} labelId={`${id}-bg`}>
          <SegmentedControl
            aria-labelledby={`${id}-bg`}
            value={background}
            onValueChange={(next) => {
              setBackground(next);
              setExported(null);
            }}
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
            onValueChange={(next) => {
              setFormat(next);
              setExported(null);
            }}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpeg", label: "JPG" },
              { value: "webp", label: "WebP" },
            ]}
          />
        </PanelGroup>

        <PanelResult>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatNumber(computed.width, locale)} × {formatNumber(computed.height, locale)} px
          </p>
          <Button size="lg" className="w-full" disabled={exporting || items.length < 1} onClick={handleDownload}>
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
      </Panel>
    </Workspace>
  );
}
