import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { CheckIcon, CopyIcon, DownloadIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { extractPalette, isLightColor, paletteCss, renderPaletteCard, type Swatch } from "./logic";

type ColorFormat = "hex" | "rgb" | "hsl";
const countOptions = ["5", "6", "8", "10"] as const;
const formatOptions: { value: ColorFormat; label: string }[] = [
  { value: "hex", label: "HEX" },
  { value: "rgb", label: "RGB" },
  { value: "hsl", label: "HSL" },
];

export default function ImagePalette({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-palette"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [pixels, setPixels] = useState<Uint8ClampedArray | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [count, setCount] = useState<(typeof countOptions)[number]>("6");
  const [format, setFormat] = useState<ColorFormat>("hex");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const preview = useObjectUrl(file);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    void decodeImage(file)
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close();
          return;
        }
        const scale = Math.min(1, 200 / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.drawImage(bitmap, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        setDimensions({ width: bitmap.width, height: bitmap.height });
        setPixels(data);
        setUnreadable(false);
        bitmap.close();
        canvas.width = 0;
        canvas.height = 0;
      })
      .catch(() => {
        if (!cancelled) {
          setPixels(null);
          setUnreadable(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  function open(files: File[]) {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setPixels(null);
    setDimensions(null);
    setUnreadable(false);
  }

  async function copyColor(swatch: Swatch) {
    const value = swatch[format];
    try {
      await navigator.clipboard.writeText(value);
      setCopiedHex(swatch.hex);
      window.setTimeout(() => setCopiedHex((current) => (current === swatch.hex ? null : current)), 1400);
    } catch {
      return;
    }
  }

  async function downloadPng(swatches: Swatch[]) {
    if (!file || swatches.length === 0) return;
    const blob = await renderPaletteCard(swatches);
    saveBlob(blob, `${baseName(file.name)}-${t.suffix}.png`);
  }

  if (!file) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" onFiles={open} />
      </WorkspaceEmpty>
    );
  }

  const swatches = pixels ? extractPalette(pixels, Number(count)) : [];
  const css = paletteCss(swatches);

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={dimensions ? `${dimensions.width} × ${dimensions.height} px · ${formatBytes(file.size, locale)}` : formatBytes(file.size, locale)}
        >
          <FileDrop lang={lang} kind="image" compact onFiles={open} />
        </CanvasBar>

        {unreadable ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : (
          <div className="grid flex-1 content-start gap-4">
            {preview && (
              <div className="grid place-items-center">
                <img src={preview} alt={file.name} className="max-h-[min(46dvh,26rem)] max-w-full rounded-md object-contain shadow-[0_1px_3px_oklch(0_0_0/12%)]" />
              </div>
            )}
            {swatches.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {swatches.map((swatch) => {
                  const light = isLightColor(swatch.r, swatch.g, swatch.b);
                  const copied = copiedHex === swatch.hex;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => void copyColor(swatch)}
                      className="group flex flex-col overflow-hidden rounded-xl border text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/30"
                    >
                      <div
                        className="flex h-20 w-full items-end justify-between p-2.5"
                        style={{ backgroundColor: swatch.hex, color: light ? "#111827" : "#F9FAFB" }}
                      >
                        <span className="text-[11px] font-medium opacity-80 tabular-nums">{Math.round(swatch.share * 100)}%</span>
                        {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-90" />}
                      </div>
                      <div className="bg-card px-2.5 py-2">
                        <p className="truncate font-mono text-xs font-semibold text-foreground">{swatch[format]}</p>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">{format === "hex" ? swatch.rgb : swatch.hex}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.colors} labelId={`${id}-count`}>
          <SegmentedControl
            aria-labelledby={`${id}-count`}
            value={count}
            onValueChange={setCount}
            options={countOptions.map((value) => ({ value, label: value }))}
          />
        </PanelGroup>

        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl aria-labelledby={`${id}-format`} value={format} onValueChange={setFormat} options={formatOptions} />
        </PanelGroup>

        {swatches.length > 0 && (
          <PanelGroup label={t.cssVariables}>
            <pre className="max-h-44 overflow-auto rounded-lg border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
              {css}
            </pre>
            <CopyButton value={css} label={t.copyCss} />
          </PanelGroup>
        )}

        <PanelResult>
          <p className="text-xs text-muted-foreground">{t.clickToCopy}</p>
          <MainButton size="lg" className="w-full" disabled={swatches.length === 0} onClick={() => void downloadPng(swatches)}>
            <DownloadIcon />
            {t.downloadCard}
          </MainButton>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
