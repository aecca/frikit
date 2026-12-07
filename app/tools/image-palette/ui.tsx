import { cn } from "cn";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { CheckIcon, CopyIcon, DownloadIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { decodeImage, fitWithin } from "~/lib/image";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { checkers, fitStage, stage } from "~/lib/stage";
import {
  type Color,
  type ColorSample,
  describeColor,
  extractPalette,
  formatShare,
  isLightColor,
  paletteCss,
  renderPaletteCard,
  sampleColors,
  sampleSize,
  type Swatch,
} from "./logic";

type ColorFormat = "hex" | "rgb" | "hsl";
type Ready = { status: "ready"; bitmap: ImageBitmap; sample: ColorSample };
type Picture = { status: "loading" } | { status: "unreadable" } | Ready;
type Point = { x: number; y: number };
type Aim = Point & { color: Color | null; touch: boolean };
type Picked = Point & { color: Color | null };

const countOptions = ["5", "6", "8", "10"] as const;
const formatOptions: { value: ColorFormat; label: string }[] = [
  { value: "hex", label: "HEX" },
  { value: "rgb", label: "RGB" },
  { value: "hsl", label: "HSL" },
];
const previewSide = 1400;
const loupeSide = 9;
const pickerHeight = { "--stage-h": "min(46dvh, 26rem)" } as CSSProperties;
const arrows = new Map<string, [number, number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);

let probe: CanvasRenderingContext2D | null = null;

function colorAt(bitmap: ImageBitmap, x: number, y: number): Color | null {
  if (!probe) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    probe = canvas.getContext("2d", { willReadFrequently: true });
    if (!probe) return null;
  }
  probe.clearRect(0, 0, 1, 1);
  probe.imageSmoothingEnabled = false;
  probe.drawImage(bitmap, x, y, 1, 1, 0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return a === 0 ? null : describeColor(r, g, b);
}

function readSample(bitmap: ImageBitmap) {
  const size = sampleSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    return sampleColors(ctx.getImageData(0, 0, size.width, size.height).data);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function useDecodedImage(file: File | null): Picture | null {
  const [loaded, setLoaded] = useState<{ file: File; picture: Picture } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    let made: ImageBitmap | null = null;
    decodeImage(file)
      .then((bitmap) => {
        if (!active) {
          bitmap.close();
          return;
        }
        made = bitmap;
        setLoaded({ file, picture: { status: "ready", bitmap, sample: readSample(bitmap) } });
      })
      .catch(() => {
        if (active) setLoaded({ file, picture: { status: "unreadable" } });
      });
    return () => {
      active = false;
      made?.close();
    };
  }, [file]);

  if (!file) return null;
  return loaded?.file === file ? loaded.picture : { status: "loading" };
}

function percent(value: number, size: number) {
  return `${((value + 0.5) / size) * 100}%`;
}

function Loupe({ bitmap, aim }: { bitmap: ImageBitmap; aim: Aim }) {
  const t = useMessages().tools["image-palette"].ui;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const half = (loupeSide - 1) / 2;
    ctx.clearRect(0, 0, loupeSide, loupeSide);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, aim.x - half, aim.y - half, loupeSide, loupeSide, 0, 0, loupeSide, loupeSide);
  }, [bitmap, aim.x, aim.y]);

  const left = (aim.x + 0.5) / bitmap.width;
  const top = (aim.y + 0.5) / bitmap.height;
  const shift = aim.touch
    ? top < 0.35
      ? `${left > 0.5 ? "calc(-100% - 2.5rem)" : "2.5rem"}, -50%`
      : "-50%, calc(-100% - 3rem)"
    : `${left > 0.6 ? "calc(-100% - 1rem)" : "1rem"}, ${top < 0.4 ? "1rem" : "calc(-100% - 1rem)"}`;

  return (
    <>
      <span
        aria-hidden
        style={{ left: percent(aim.x, bitmap.width), top: percent(aim.y, bitmap.height) }}
        className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_oklch(0_0_0/55%)]"
      />
      <div
        aria-hidden
        style={{ left: percent(aim.x, bitmap.width), top: percent(aim.y, bitmap.height), transform: `translate(${shift})` }}
        className="pointer-events-none absolute z-10 grid w-24 gap-1 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg"
      >
        <div className={cn("relative overflow-hidden rounded-lg", checkers)}>
          <canvas ref={canvasRef} width={loupeSide} height={loupeSide} className="block aspect-square w-full [image-rendering:pixelated]" />
          <span className="absolute top-1/2 left-1/2 size-[calc(100%/9)] -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow-[0_0_0_1px_oklch(0_0_0/60%)]" />
        </div>
        <p className="truncate text-center font-mono text-[11px] font-medium">{aim.color ? aim.color.hex : t.transparent}</p>
      </div>
    </>
  );
}

function Picker({ bitmap, picked, onPick }: { bitmap: ImageBitmap; picked: Picked | null; onPick: (point: Point) => void }) {
  const t = useMessages().tools["image-palette"].ui;
  const hint = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pressed = useRef<number | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const size = fitWithin(bitmap.width, bitmap.height, previewSide, previewSide);
  const small = Math.max(bitmap.width, bitmap.height) <= 256;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  }, [bitmap, size.width, size.height]);

  function aimAt(point: Point, touch: boolean) {
    setAim({ ...point, color: colorAt(bitmap, point.x, point.y), touch });
  }

  function pixelAt(event: ReactPointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / Math.max(1, rect.width)) * bitmap.width);
    const y = Math.floor(((event.clientY - rect.top) / Math.max(1, rect.height)) * bitmap.height);
    return { x: Math.min(bitmap.width - 1, Math.max(0, x)), y: Math.min(bitmap.height - 1, Math.max(0, y)) };
  }

  function start(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.current = event.pointerId;
    aimAt(pixelAt(event), event.pointerType === "touch");
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const touch = event.pointerType === "touch";
    if (touch && pressed.current !== event.pointerId) return;
    aimAt(pixelAt(event), touch);
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>) {
    if (pressed.current !== event.pointerId) return;
    pressed.current = null;
    if (event.type !== "pointerup") {
      setAim(null);
      return;
    }
    const point = pixelAt(event);
    onPick(point);
    if (event.pointerType === "touch") setAim(null);
    else aimAt(point, false);
  }

  function leave(event: ReactPointerEvent<HTMLDivElement>) {
    if (pressed.current === null && event.pointerType !== "touch") setAim(null);
  }

  function center(): Point {
    return picked ?? { x: Math.floor(bitmap.width / 2), y: Math.floor(bitmap.height / 2) };
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const direction = arrows.get(event.key);
    if (direction) {
      event.preventDefault();
      const from = aim ?? center();
      const step = Math.max(1, Math.round(Math.max(bitmap.width, bitmap.height) * (event.shiftKey ? 0.05 : 0.01)));
      aimAt(
        {
          x: Math.min(bitmap.width - 1, Math.max(0, from.x + direction[0] * step)),
          y: Math.min(bitmap.height - 1, Math.max(0, from.y + direction[1] * step)),
        },
        false,
      );
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const point = aim ?? center();
      onPick(point);
      aimAt(point, false);
    }
  }

  return (
    <div className={stage} style={pickerHeight}>
      <div
        role="application"
        tabIndex={0}
        aria-label={t.picker}
        aria-describedby={hint}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={leave}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) aimAt(center(), false);
        }}
        onBlur={() => setAim(null)}
        style={fitStage(size.width / size.height)}
        className={cn(
          "relative cursor-crosshair touch-none rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)] outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40",
          checkers,
        )}
      >
        <canvas ref={canvasRef} className={cn("pointer-events-none block size-full rounded-md", small && "[image-rendering:pixelated]")} />
        {picked && !aim && (
          <span
            aria-hidden
            style={{ left: percent(picked.x, bitmap.width), top: percent(picked.y, bitmap.height), backgroundColor: picked.color?.hex }}
            className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_oklch(0_0_0/55%)]"
          />
        )}
        {aim && <Loupe bitmap={bitmap} aim={aim} />}
      </div>
      <p id={hint} className="sr-only">
        {t.pickKeys}
      </p>
    </div>
  );
}

function PickedColor({ picked, format, copied, onCopy }: { picked: Picked | null; format: ColorFormat; copied: string | null; onCopy: (value: string) => void }) {
  const app = useMessages().app;
  const t = useMessages().tools["image-palette"].ui;
  if (!picked) return <p className="text-center text-xs text-pretty text-muted-foreground">{t.pickHint}</p>;
  if (!picked.color) return <p className="text-center text-xs text-pretty text-muted-foreground">{t.transparentSpot}</p>;
  const value = picked.color[format];
  const done = copied === value;
  return (
    <div className="mx-auto flex w-full max-w-sm items-center gap-3 rounded-xl border bg-card p-2">
      <span className="size-9 shrink-0 rounded-lg shadow-[inset_0_0_0_1px_oklch(0_0_0/12%)]" style={{ backgroundColor: picked.color.hex }} />
      <div className="grid min-w-0 flex-1">
        <p className="truncate font-mono text-xs font-semibold text-foreground">{value}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">{format === "hex" ? picked.color.rgb : picked.color.hex}</p>
      </div>
      <Button variant="outline" size="sm" onClick={() => onCopy(value)}>
        {done ? <CheckIcon /> : <CopyIcon />}
        {done ? app.copied : app.copy}
      </Button>
    </div>
  );
}

export default function ImagePalette({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-palette"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState<(typeof countOptions)[number]>("6");
  const [format, setFormat] = useState<ColorFormat>("hex");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [cardFailed, setCardFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const picture = useDecodedImage(file);
  const ready = picture?.status === "ready" ? picture : null;
  const swatches = useMemo(() => (ready ? extractPalette(ready.sample, Number(count)) : []), [ready, count]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function open(files: File[]) {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setPicked(null);
    setCardFailed(false);
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    setCopied(value);
    setAnnouncement(t.copiedValue(value));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 1500);
  }

  function pick(point: Point) {
    if (!ready) return;
    const color = colorAt(ready.bitmap, point.x, point.y);
    setPicked({ ...point, color });
    if (color) void copy(color[format]);
    else setAnnouncement(t.transparentSpot);
  }

  async function downloadCard() {
    if (!file || swatches.length === 0) return;
    setCardFailed(false);
    try {
      saveBlob(await renderPaletteCard(swatches), `${baseName(file.name)}-${t.suffix}.png`);
    } catch {
      setCardFailed(true);
    }
  }

  if (!file) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" onFiles={open} />
      </WorkspaceEmpty>
    );
  }

  const css = paletteCss(swatches);
  const meta = ready
    ? `${formatNumber(ready.bitmap.width, locale)} × ${formatNumber(ready.bitmap.height, locale)} px · ${formatBytes(file.size, locale)}`
    : formatBytes(file.size, locale);

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="image" compact onFiles={open} />
        </CanvasBar>

        {picture?.status === "unreadable" && <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>}
        {picture?.status === "loading" && (
          <div className={stage} style={pickerHeight}>
            <div
              role="status"
              aria-label={t.loading}
              style={fitStage(4 / 3)}
              className="animate-pulse rounded-md bg-muted motion-reduce:animate-none"
            />
          </div>
        )}
        {ready && (
          <div className="grid flex-1 content-start gap-4">
            <Picker bitmap={ready.bitmap} picked={picked} onPick={pick} />
            <PickedColor picked={picked} format={format} copied={copied} onCopy={(value) => void copy(value)} />
            {swatches.length === 0 && <p className="text-center text-sm text-muted-foreground">{t.noColors}</p>}
            {swatches.length > 0 && swatches.length < Number(count) && (
              <p className="text-xs text-pretty text-muted-foreground">{t.fewColors(swatches.length)}</p>
            )}
            {swatches.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {swatches.map((swatch) => (
                  <SwatchButton
                    key={swatch.hex}
                    swatch={swatch}
                    format={format}
                    share={formatShare(swatch.share, locale)}
                    copied={copied === swatch[format]}
                    onCopy={(value) => void copy(value)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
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
          {cardFailed && (
            <p role="alert" className="text-xs text-pretty text-destructive">
              {t.cardFailed}
            </p>
          )}
          <MainButton size="lg" className="w-full" disabled={swatches.length === 0} onClick={() => void downloadCard()}>
            <DownloadIcon />
            {t.downloadCard}
          </MainButton>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function SwatchButton({
  swatch,
  format,
  share,
  copied,
  onCopy,
}: {
  swatch: Swatch;
  format: ColorFormat;
  share: string;
  copied: boolean;
  onCopy: (value: string) => void;
}) {
  const light = isLightColor(swatch.r, swatch.g, swatch.b);
  return (
    <button
      type="button"
      onClick={() => onCopy(swatch[format])}
      className="group flex flex-col overflow-hidden rounded-xl border text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/30 motion-reduce:transition-none"
    >
      <div className="flex h-20 w-full items-end justify-between p-2.5" style={{ backgroundColor: swatch.hex, color: light ? "#111827" : "#F9FAFB" }}>
        <span className="text-[11px] font-medium opacity-80 tabular-nums">{share}</span>
        {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-3.5 opacity-0 transition-opacity group-hover:opacity-90" />}
      </div>
      <div className="bg-card px-2.5 py-2">
        <p className="truncate font-mono text-xs font-semibold text-foreground">{swatch[format]}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">{format === "hex" ? swatch.rgb : swatch.hex}</p>
      </div>
    </button>
  );
}
