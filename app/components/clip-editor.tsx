import { cn } from "cn";
import { FileVideoCameraIcon, PauseIcon, PlayIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { TimeRange } from "~/components/time-range";
import { Button } from "~/components/ui/button";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { isAbortError, readFrames } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import {
  coverCrop,
  type Edge,
  edgeTime,
  movedEdge,
  moveEdge,
  nearestEdge,
  type Span,
  snap,
  tileCount,
  tileDecodeWidth,
  tileTimes,
  timeAt,
} from "~/lib/media/timeline";
import type { VideoMedia } from "~/lib/media/types";
import type { SourceState } from "~/lib/media/video-source";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";

const texts = {
  es: {
    reading: "Leyendo…",
    preview: "Vista previa",
    play: "Reproducir selección",
    pause: "Pausar",
    noPreview: "Tu navegador no puede mostrar este video, pero puedes elegir la parte con los tiempos.",
  },
  pt: {
    reading: "Lendo…",
    preview: "Prévia",
    play: "Reproduzir seleção",
    pause: "Pausar",
    noPreview: "Seu navegador não consegue mostrar este vídeo, mas você pode escolher o trecho pelos tempos.",
  },
  en: {
    reading: "Reading…",
    preview: "Preview",
    play: "Play selection",
    pause: "Pause",
    noPreview: "Your browser cannot show this video, but you can pick the part with the times.",
  },
};

export function ClipHeader({
  lang,
  file,
  state,
  onFiles,
}: {
  lang: Lang;
  file: File;
  state: SourceState;
  onFiles: (files: File[]) => void;
}) {
  const locale = useNumberLocale(lang);
  let meta: ReactNode = texts[lang].reading;
  if (state.status === "problem") {
    meta = (
      <span role="alert" className="text-destructive">
        {mediaProblem(lang, state.problem, "video")}
      </span>
    );
  }
  if (state.status === "ready") meta = `${formatTime(state.info.duration, locale)} · ${formatBytes(state.info.size, locale)}`;
  return (
    <FileList>
      <FileRow icon={<FileVideoCameraIcon />} name={file.name} meta={meta}>
        <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );
}

function pixelRatio() {
  return typeof window === "undefined" ? 1 : Math.min(3, window.devicePixelRatio || 1);
}

function percent(part: number, whole: number) {
  return `${Math.min(100, Math.max(0, (part / whole) * 100))}%`;
}

function containSize(box: Size, aspect: number): Size {
  return box.width / box.height > aspect
    ? { width: box.height * aspect, height: box.height }
    : { width: box.width, height: box.width / aspect };
}

export function ClipEditor({
  lang,
  file,
  info,
  span,
  onSpanChange,
  minLength,
  maxLength,
  loop = false,
  muted = false,
}: {
  lang: Lang;
  file: File;
  info: VideoMedia;
  span: Span;
  onSpanChange: (span: Span) => void;
  minLength?: number;
  maxLength?: number;
  loop?: boolean;
  muted?: boolean;
}) {
  const t = texts[lang];
  const { duration } = info;
  const aspect = info.video.width / info.video.height;
  const videoRef = useRef<HTMLVideoElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const spanRef = useRef(span);
  const wanted = useRef(span[0]);
  const stillWanted = useRef<number | null>(null);
  const stillBusy = useRef(false);
  const alive = useRef<AbortController | null>(null);
  const url = useObjectUrl(file);
  const [playable, setPlayable] = useState(true);
  const [framed, setFramed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(span[0]);
  const [still, setStill] = useState<"waiting" | "shown" | "failed">("waiting");
  const needStill = !playable || !framed;

  useEffect(() => {
    const previous = spanRef.current;
    spanRef.current = span;
    const edge = movedEdge(previous, span);
    const video = videoRef.current;
    if (edge === null || (video && !video.paused)) return;
    seek(edgeTime(span, edge));
  }, [span]);

  useEffect(() => {
    const controller = new AbortController();
    alive.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!needStill) return;
    stillWanted.current = shown;
    const timer = setTimeout(() => void showStill(), playable ? 400 : 0);
    return () => clearTimeout(timer);
  }, [needStill, playable, shown]);

  useEffect(() => {
    const video = videoRef.current;
    if (!playing || !video) return;
    let frame = 0;
    const tick = () => {
      const [start, end] = spanRef.current;
      if (video.currentTime >= end) {
        if (loop) {
          video.currentTime = start;
        } else {
          video.pause();
          wanted.current = edgeTime(spanRef.current, 1);
          video.currentTime = wanted.current;
        }
      }
      if (playheadRef.current) playheadRef.current.style.left = percent(video.currentTime, duration);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, loop, duration]);

  async function showStill() {
    const signal = alive.current?.signal;
    if (stillBusy.current || !signal || signal.aborted) return;
    stillBusy.current = true;
    try {
      while (stillWanted.current !== null && !signal.aborted) {
        const time = stillWanted.current;
        stillWanted.current = null;
        const box = stillRef.current?.parentElement;
        const shownSize = box ? containSize({ width: box.clientWidth, height: box.clientHeight }, aspect) : { width: 640, height: 360 };
        const width = Math.round(Math.min(info.video.width, 1280, Math.max(160, shownSize.width * pixelRatio())));
        await readFrames(file, [time], width, {
          signal,
          onFrame: (_, bitmap) => {
            const canvas = stillRef.current;
            const context = canvas?.getContext("2d");
            if (canvas && context) {
              canvas.width = bitmap.width;
              canvas.height = bitmap.height;
              context.drawImage(bitmap, 0, 0);
              setStill("shown");
            }
            bitmap.close();
          },
        });
      }
    } catch (error) {
      if (!isAbortError(error)) setStill("failed");
    } finally {
      stillBusy.current = false;
    }
  }

  function seek(time: number) {
    wanted.current = time;
    setShown(time);
    const video = videoRef.current;
    if (!video || !playable || video.readyState < 1 || video.seeking) return;
    video.currentTime = time;
  }

  function change(next: Span) {
    const previous = spanRef.current;
    if (next[0] === previous[0] && next[1] === previous[1]) return;
    const edge = movedEdge(previous, next);
    spanRef.current = next;
    onSpanChange(next);
    if (edge === null) return;
    videoRef.current?.pause();
    seek(edgeTime(next, edge));
  }

  function drag(edge: Edge, time: number) {
    change(moveEdge(spanRef.current, edge, time, duration, minLength, maxLength));
  }

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
      return;
    }
    const [start, end] = spanRef.current;
    if (video.currentTime < start || video.currentTime >= end - 0.01) video.currentTime = start;
    void video.play().catch(() => undefined);
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <div
          className="relative max-h-[min(22rem,55vh)] w-full overflow-hidden rounded-xl bg-muted"
          style={{ aspectRatio: `${info.video.width} / ${info.video.height}` }}
        >
          {playable && url && (
            <video
              ref={videoRef}
              src={url}
              muted={muted}
              playsInline
              preload="auto"
              aria-label={t.preview}
              className={cn("absolute inset-0 size-full object-contain", !framed && "invisible")}
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                if (video.videoWidth === 0) setPlayable(false);
                else video.currentTime = wanted.current;
              }}
              onLoadedData={() => setFramed(true)}
              onSeeked={(event) => {
                const video = event.currentTarget;
                setFramed(true);
                if (video.paused && Math.abs(video.currentTime - wanted.current) > 0.0005) video.currentTime = wanted.current;
              }}
              onError={() => {
                setPlayable(false);
                setPlaying(false);
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
          )}
          <canvas
            ref={stillRef}
            aria-hidden
            className={cn("absolute inset-0 size-full object-contain", (!needStill || still !== "shown") && "hidden")}
          />
          {!playable && still === "failed" && (
            <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-balance text-muted-foreground">
              {t.noPreview}
            </p>
          )}
        </div>
        {playable && (
          <div>
            <Button variant="outline" disabled={!framed} onClick={toggle}>
              {playing ? <PauseIcon /> : <PlayIcon />}
              {playing ? t.pause : t.play}
            </Button>
          </div>
        )}
      </div>
      <div className="grid gap-2">
        <Filmstrip
          file={file}
          duration={duration}
          aspect={aspect}
          span={span}
          playing={playing}
          playheadRef={playheadRef}
          onDrag={drag}
        />
        <TimeRange
          lang={lang}
          duration={duration}
          value={span}
          onChange={change}
          minLength={minLength}
          maxLength={maxLength}
        />
      </div>
    </div>
  );
}

const stripHeight = 44;

type Drag = { pointer: number; x: number; edge: Edge | null };

function Filmstrip({
  file,
  duration,
  aspect,
  span,
  playing,
  playheadRef,
  onDrag,
}: {
  file: File;
  duration: number;
  aspect: number;
  span: Span;
  playing: boolean;
  playheadRef: RefObject<HTMLDivElement | null>;
  onDrag: (edge: Edge, time: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiles = useRef<(ImageBitmap | undefined)[]>([]);
  const dragging = useRef<Drag | null>(null);
  const [width, setWidth] = useState(0);
  const ratio = pixelRatio();
  const count = tileCount(width, stripHeight, aspect);
  const decodeWidth = count > 0 ? tileDecodeWidth({ width: width / count, height: stripHeight }, aspect, ratio) : 0;
  const [start, end] = span;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    setWidth(Math.round(box.clientWidth));
    const observer = new ResizeObserver(() => setWidth(Math.round(box.clientWidth)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(stripHeight * ratio);
    tiles.current.forEach((bitmap, index) => bitmap && paintTile(canvas, bitmap, index, tiles.current.length));
  }, [width, ratio]);

  useEffect(() => {
    if (count === 0) return;
    const controller = new AbortController();
    const bitmaps: (ImageBitmap | undefined)[] = Array.from({ length: count });
    const timer = setTimeout(() => {
      readFrames(file, tileTimes(duration, count), decodeWidth, {
        signal: controller.signal,
        onFrame: (index, bitmap) => {
          const canvas = canvasRef.current;
          if (controller.signal.aborted || !canvas) {
            bitmap.close();
            return;
          }
          if (tiles.current !== bitmaps) {
            tiles.current.forEach((old) => old?.close());
            tiles.current = bitmaps;
            canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
          }
          bitmaps[index] = bitmap;
          paintTile(canvas, bitmap, index, count);
        },
      }).catch(() => undefined);
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [file, duration, count, decodeWidth]);

  useEffect(() => {
    return () => {
      tiles.current.forEach((bitmap) => bitmap?.close());
      tiles.current = [];
    };
  }, []);

  function timeOf(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return snap(timeAt(event.clientX - rect.left, rect.width, duration));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const time = timeOf(event);
    const edge = event.pointerType === "mouse" ? nearestEdge(span, time) : null;
    dragging.current = { pointer: event.pointerId, x: event.clientX, edge };
    if (edge !== null) {
      event.preventDefault();
      onDrag(edge, time);
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = dragging.current;
    if (!current || current.pointer !== event.pointerId) return;
    const time = timeOf(event);
    if (current.edge === null) {
      if (Math.abs(event.clientX - current.x) < 4) return;
      const rect = event.currentTarget.getBoundingClientRect();
      current.edge = nearestEdge(span, snap(timeAt(current.x - rect.left, rect.width, duration)));
    }
    onDrag(current.edge, time);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = dragging.current;
    if (!current || current.pointer !== event.pointerId) return;
    dragging.current = null;
    if (current.edge === null) {
      const time = timeOf(event);
      onDrag(nearestEdge(span, time), time);
    }
  }

  return (
    <div
      ref={boxRef}
      aria-hidden
      className="relative h-11 cursor-pointer touch-pan-y overflow-hidden rounded-md bg-muted select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (dragging.current = null)}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      <div className="absolute inset-y-0 left-0 bg-background/70" style={{ width: percent(start, duration) }} />
      <div className="absolute inset-y-0 right-0 bg-background/70" style={{ width: percent(duration - end, duration) }} />
      <div
        className="absolute inset-y-0 rounded-md border-2 border-primary"
        style={{ left: percent(start, duration), width: percent(end - start, duration) }}
      />
      <div
        ref={playheadRef}
        className={cn("absolute inset-y-0 -ml-px w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]", !playing && "hidden")}
      />
    </div>
  );
}

function paintTile(canvas: HTMLCanvasElement, bitmap: ImageBitmap, index: number, count: number) {
  const context = canvas.getContext("2d");
  if (!context || count === 0) return;
  const left = Math.round((index * canvas.width) / count);
  const right = Math.round(((index + 1) * canvas.width) / count);
  const crop = coverCrop(bitmap, { width: right - left, height: canvas.height });
  context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, left, 0, right - left, canvas.height);
}
