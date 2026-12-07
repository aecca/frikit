import { cn } from "cn";
import { type CSSProperties, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, FileUpIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { imageFormats } from "~/lib/image";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { fitStage, stage } from "~/lib/stage";
import { exportSize, optimizeSvg, parseSvg, rasterizeSvg, rootAttributes, sampleSvg, sizedSvg, type SvgRasterFormat, svgSize } from "./logic";

type ScaleOption = "1" | "2" | "4";
type BgOption = "transparent" | "white";

const formatOptions: { value: SvgRasterFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "jpeg", label: "JPG" },
  { value: "webp", label: "WebP" },
];
const scaleOptions: { value: ScaleOption; label: string }[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
  { value: "4", label: "4×" },
];
const previewHeight = { "--stage-h": "min(42dvh, 20rem)" } as CSSProperties;
const lightCheckers = "bg-white bg-[repeating-conic-gradient(#e7e5e4_0_25%,#ffffff_0_50%)] bg-size-[16px_16px]";

export default function SvgConverter({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["svg-converter"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState("vector.svg");
  const [markup, setMarkup] = useState(sampleSvg);
  const [format, setFormat] = useState<SvgRasterFormat>("png");
  const [scale, setScale] = useState<ScaleOption>("2");
  const [bg, setBg] = useState<BgOption>("transparent");
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [lastOutput, setLastOutput] = useState<File | null>(null);

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (!handed) return;
    void handed.text().then((text) => {
      setFileName(handed.name);
      setMarkup(text);
    });
  }, []);

  const browser = useBrowserValue(() => true, false);
  const source = useDeferredValue(markup);
  const doc = useMemo(() => (browser ? parseSvg(source) : undefined), [browser, source]);
  const size = useMemo(() => (doc ? svgSize(rootAttributes(doc)) : null), [doc]);
  const base = size ? { width: Math.max(1, Math.round(size.width)), height: Math.max(1, Math.round(size.height)) } : null;
  const target = size ? exportSize(size, Number(scale)) : null;
  const optimized = useMemo(() => (doc ? optimizeSvg(doc) : null), [doc]);
  const rawBytes = useMemo(() => new Blob([source]).size, [source]);
  const optBytes = useMemo(() => (optimized ? new Blob([optimized]).size : 0), [optimized]);
  const smaller = optimized !== null && optBytes < rawBytes;
  const savedPct = smaller ? Math.max(1, Math.round(((rawBytes - optBytes) / rawBytes) * 100)) : 0;
  const white = bg === "white" || format === "jpeg";

  const previewBlob = useMemo(() => {
    if (!doc || !size) return null;
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, Math.round(size.height));
    return new Blob([sizedSvg(doc, size, width, height)], { type: "image/svg+xml" });
  }, [doc, size]);
  const previewUrl = useObjectUrl(previewBlob);
  const pixels = (width: number, height: number) => `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;

  async function openFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setFileName(file.name);
    setMarkup(text);
    setLastOutput(null);
    setExportError(false);
  }

  async function downloadRaster() {
    if (!doc || !size || !target) return;
    setBusy(true);
    setExportError(false);
    try {
      const sized = sizedSvg(doc, size, target.width, target.height);
      const result = await rasterizeSvg(sized, target.width, target.height, format, white ? "#ffffff" : null);
      const name = `${baseName(fileName)}.${imageFormats[result.format].extension}`;
      const output = new File([result.blob], name, { type: result.blob.type });
      saveBlob(output, name);
      setLastOutput(output);
    } catch {
      setExportError(true);
    } finally {
      setBusy(false);
    }
  }

  function downloadOptimizedSvg() {
    if (!optimized) return;
    saveBlob(new Blob([optimized], { type: "image/svg+xml" }), `${baseName(fileName)}-${t.minSuffix}.svg`);
  }

  function applyOptimized() {
    if (!optimized) return;
    setMarkup(optimized);
    setLastOutput(null);
  }

  return (
    <Workspace>
      <Canvas aria-label={fileName}>
        <CanvasBar title={fileName} meta={base ? `${pixels(base.width, base.height)} · ${formatBytes(rawBytes, locale)}` : formatBytes(rawBytes, locale)}>
          <input
            ref={fileInput}
            type="file"
            accept=".svg,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              void openFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
            <FileUpIcon />
            {t.openSvg}
          </Button>
        </CanvasBar>

        {doc === null && <CanvasProblem icon={<ImageOffIcon />}>{t.invalidSvg}</CanvasProblem>}
        {doc !== null && (
          <div className={stage} style={previewHeight}>
            {base && previewUrl ? (
              <div
                style={fitStage(base.width / base.height)}
                className={cn("overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", white ? "bg-white" : lightCheckers)}
              >
                <img src={previewUrl} alt={fileName} className="block size-full" />
              </div>
            ) : (
              <div style={fitStage(3 / 2)} className="animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
            )}
          </div>
        )}

        <div className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t.sourceCode}</span>
          <Textarea
            aria-label={t.sourceCode}
            rows={5}
            spellCheck={false}
            value={markup}
            onChange={(event) => {
              setMarkup(event.target.value);
              setLastOutput(null);
            }}
            className="max-h-52 font-mono text-xs leading-relaxed"
          />
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.rasterExport} labelId={`${id}-fmt`}>
          <SegmentedControl
            aria-labelledby={`${id}-fmt`}
            value={format}
            onValueChange={(next) => {
              setFormat(next);
              setLastOutput(null);
            }}
            options={formatOptions}
          />
          <SegmentedControl
            aria-label={t.scale}
            value={scale}
            onValueChange={(next) => {
              setScale(next);
              setLastOutput(null);
            }}
            options={scaleOptions}
          />
          {format !== "jpeg" && (
            <SegmentedControl
              aria-label={t.background}
              value={bg}
              onValueChange={(next: BgOption) => {
                setBg(next);
                setLastOutput(null);
              }}
              options={[
                { value: "transparent", label: t.transparent },
                { value: "white", label: t.white },
              ]}
            />
          )}
          {target && <p className="text-xs text-muted-foreground tabular-nums">{pixels(target.width, target.height)}</p>}
          {target?.reduced && <p className="text-xs text-pretty text-muted-foreground">{t.reduced(pixels(target.full.width, target.full.height))}</p>}
          {size && !size.declared && base && <p className="text-xs text-pretty text-muted-foreground">{t.assumedSize(pixels(base.width, base.height))}</p>}
        </PanelGroup>

        <PanelGroup label={t.optimizeSvg}>
          <p className="text-xs text-pretty text-muted-foreground">{t.optimizeNote}</p>
          {doc !== undefined && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {!doc
                ? t.invalidSvg
                : !optimized
                  ? t.cannotOptimize
                  : smaller
                    ? t.savedSummary(formatBytes(rawBytes, locale), formatBytes(optBytes, locale), savedPct)
                    : t.nothingToRemove}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!smaller} onClick={applyOptimized}>
              {t.applyOptimized}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!optimized} onClick={downloadOptimizedSvg}>
              <DownloadIcon />
              .svg
            </Button>
            {optimized && <CopyButton value={optimized} label={t.copySvg} />}
          </div>
        </PanelGroup>

        <PanelResult>
          {exportError && (
            <p role="alert" className="text-xs text-destructive">
              {t.exportFailed}
            </p>
          )}
          <MainButton size="lg" className="w-full" disabled={!doc || busy} onClick={() => void downloadRaster()}>
            <DownloadIcon />
            {t.downloadRaster(imageFormats[format].label)}
          </MainButton>
          {lastOutput && <ContinueWith className="w-full justify-center" files={() => [lastOutput]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
