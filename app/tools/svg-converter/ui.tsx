import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, FileUpIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import {
  isValidSvg,
  optimizeSvg,
  parseSvgDimensions,
  renderSvgToRaster,
  sampleSvg,
  sanitizeSvg,
  type SvgRasterFormat,
} from "./logic";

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

  const valid = isValidSvg(markup);
  const baseDims = useMemo(() => parseSvgDimensions(markup), [markup]);
  const outWidth = Math.min(8192, Math.max(1, baseDims.width * Number(scale)));
  const outHeight = Math.min(8192, Math.max(1, baseDims.height * Number(scale)));

  const optimized = useMemo(() => (valid ? optimizeSvg(markup) : ""), [markup, valid]);
  const rawBytes = useMemo(() => new Blob([markup]).size, [markup]);
  const optBytes = useMemo(() => new Blob([optimized]).size, [optimized]);
  const savedPct = rawBytes > 0 ? Math.max(0, Math.round(((rawBytes - optBytes) / rawBytes) * 100)) : 0;

  const previewBlob = useMemo(
    () => (valid ? new Blob([sanitizeSvg(markup)], { type: "image/svg+xml;charset=utf-8" }) : null),
    [markup, valid],
  );
  const previewUrl = useObjectUrl(previewBlob);

  async function openFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setFileName(file.name);
    setMarkup(text);
    setLastOutput(null);
    setExportError(false);
  }

  async function downloadRaster() {
    if (!valid) return;
    setBusy(true);
    setExportError(false);
    try {
      const blob = await renderSvgToRaster(markup, outWidth, outHeight, format, bg === "white" ? "#ffffff" : null);
      const ext = format === "jpeg" ? "jpg" : format;
      const name = `${baseName(fileName)}.${ext}`;
      const output = new File([blob], name, { type: blob.type });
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
    const blob = new Blob([optimized], { type: "image/svg+xml;charset=utf-8" });
    saveBlob(blob, `${baseName(fileName)}-${t.minSuffix}.svg`);
  }

  function applyOptimized() {
    if (!optimized) return;
    setMarkup(optimized);
  }

  return (
    <Workspace>
      <Canvas aria-label={fileName}>
        <CanvasBar title={fileName} meta={`${baseDims.width} × ${baseDims.height} px · ${formatBytes(rawBytes, locale)}`}>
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

        {valid && previewUrl ? (
          <div
            className="grid min-h-52 flex-1 place-items-center overflow-hidden rounded-xl border p-6"
            style={
              bg === "white" || format === "jpeg"
                ? { backgroundColor: "#ffffff" }
                : {
                    backgroundImage:
                      "linear-gradient(45deg, var(--color-muted) 25%, transparent 25%), linear-gradient(-45deg, var(--color-muted) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--color-muted) 75%), linear-gradient(-45deg, transparent 75%, var(--color-muted) 75%)",
                    backgroundSize: "16px 16px",
                    backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                  }
            }
          >
            <img src={previewUrl} alt={fileName} className="max-h-[min(42dvh,20rem)] max-w-full object-contain" />
          </div>
        ) : (
          <CanvasProblem icon={<ImageOffIcon />}>{t.invalidSvg}</CanvasProblem>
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
          <p className="text-xs text-muted-foreground tabular-nums">
            {outWidth} × {outHeight} px
          </p>
        </PanelGroup>

        <PanelGroup label={t.optimizeSvg}>
          <p className="text-xs text-muted-foreground tabular-nums">
            {valid
              ? t.savedSummary(formatBytes(rawBytes, locale), formatBytes(optBytes, locale), savedPct)
              : t.invalidSvg}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!valid || savedPct === 0} onClick={applyOptimized}>
              {t.applyOptimized}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!valid} onClick={downloadOptimizedSvg}>
              <DownloadIcon />
              .svg
            </Button>
            {valid && <CopyButton value={optimized} label={t.copySvg} />}
          </div>
        </PanelGroup>

        <PanelResult>
          {exportError && (
            <p role="alert" className="text-xs text-destructive">
              {t.exportFailed}
            </p>
          )}
          <MainButton size="lg" className="w-full" disabled={!valid || busy} onClick={() => void downloadRaster()}>
            <DownloadIcon />
            {t.downloadRaster(format === "jpeg" ? "JPG" : format.toUpperCase())}
          </MainButton>
          {lastOutput && <ContinueWith className="w-full justify-center" files={() => [lastOutput]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
