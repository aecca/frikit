import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { cn } from "cn";
import { type PointerEvent, type Ref, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import { type Span, step } from "~/lib/media/timeline";
import { fadeGain } from "~/lib/media/types";
import { formatTime } from "~/lib/time";
import { barPeaks } from "./logic";

const pitch = 4;
const barWidth = 2;
const minBar = 2;

type Gesture = { id: number; anchor: number; x: number; drawn: boolean; left: number; width: number };

function bars(heights: Float32Array, width: number, height: number, gain?: (index: number) => number) {
  const count = heights.length;
  const spacing = width / count;
  let path = "";
  for (let index = 0; index < count; index += 1) {
    const size = Math.max(minBar, Math.min(height, heights[index] * height * (gain?.(index) ?? 1)));
    const x = Math.round(index * spacing + (spacing - barWidth) / 2);
    path += `M${x} ${((height - size) / 2).toFixed(1)}h${barWidth}v${size.toFixed(1)}h-${barWidth}z`;
  }
  return path;
}

function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function Waveform({
  duration,
  value,
  onChange,
  onDraw,
  onPick,
  peaks,
  bare,
  scale,
  fades,
  locale,
  largeStep,
  labels,
  playhead,
}: {
  duration: number;
  value: Span;
  onChange: (next: Span, moved: 0 | 1) => void;
  onDraw: (anchor: number, time: number) => void;
  onPick: (time: number) => void;
  peaks: Float32Array | null;
  bare: boolean;
  scale: number;
  fades: { in: number; out: number };
  locale: string;
  largeStep: number;
  labels: { group: string; start: string; end: string };
  playhead: Ref<HTMLSpanElement>;
}) {
  const clip = useId();
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const { width, height } = useSize(track);
  const [start, end] = value;
  const count = bare ? 0 : Math.floor(width / pitch);

  const heights = useMemo(() => {
    const result = peaks ? barPeaks(peaks, count) : new Float32Array(count);
    for (let index = 0; index < result.length; index += 1) result[index] = Math.min(1, result[index] * scale * 0.94);
    return result;
  }, [peaks, count, scale]);

  const plain = useMemo(() => (count > 0 ? bars(heights, width, height) : ""), [heights, width, height, count]);
  const faded = useMemo(() => {
    if (count === 0 || (fades.in === 0 && fades.out === 0)) return plain;
    const length = end - start;
    return bars(heights, width, height, (index) => fadeGain(((index + 0.5) / count) * duration - start, length, fades.in, fades.out));
  }, [plain, heights, width, height, count, duration, start, end, fades.in, fades.out]);

  const startX = (start / duration) * width;
  const endX = (end / duration) * width;

  function timeAt(clientX: number, { left, width: span }: { left: number; width: number }) {
    const fraction = Math.min(1, Math.max(0, (clientX - left) / span));
    return Math.round(fraction * duration * 10) / 10;
  }

  function focusHandle(index: 0 | 1) {
    track.current?.querySelector<HTMLInputElement>(`[data-slot="slider-thumb"][data-index="${index}"] input`)?.focus({ preventScroll: true });
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest('[data-slot="slider-thumb"]')) return;
    event.preventDefault();
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    gesture.current = { id: event.pointerId, anchor: timeAt(event.clientX, box), x: event.clientX, drawn: false, left: box.left, width: box.width };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.drawn && Math.abs(event.clientX - current.x) < 4) return;
    current.drawn = true;
    onDraw(current.anchor, timeAt(event.clientX, current));
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (current.drawn) {
      focusHandle(timeAt(event.clientX, current) < current.anchor ? 0 : 1);
      return;
    }
    onPick(current.anchor);
    focusHandle(Math.abs(current.anchor - start) <= Math.abs(current.anchor - end) ? 0 : 1);
  }

  return (
    <Slider
      aria-label={labels.group}
      value={[start, end]}
      min={0}
      max={duration}
      step={step}
      largeStep={largeStep}
      minStepsBetweenThumbs={1}
      format={(seconds) => formatTime(seconds, locale, 1)}
      locale={locale}
      onValueChange={(next, details) => {
        if (Array.isArray(next)) onChange([next[0], next[1]], details.thumb === 1 ? 1 : 0);
      }}
    >
      <SliderControl
        onPointerDownCapture={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={() => {
          gesture.current = null;
        }}
        className={cn(
          "relative cursor-text touch-pan-y! rounded-lg bg-muted/70 px-3 select-none dark:bg-muted/50",
          bare ? "h-16" : "h-24 sm:h-28 @2xl/main:h-[min(calc(var(--stage-h)-5.5rem),40rem)]",
        )}
      >
        <SliderTrack ref={track} className="h-full w-full">
          <svg aria-hidden width={width} height={height} className="absolute inset-0 overflow-visible">
            <defs>
              <clipPath id={`${clip}-in`}>
                <rect x={startX} y={0} width={Math.max(0, endX - startX)} height={height} />
              </clipPath>
              <clipPath id={`${clip}-out`}>
                <rect x={-12} y={0} width={startX + 12} height={height} />
                <rect x={endX} y={0} width={Math.max(0, width - endX + 12)} height={height} />
              </clipPath>
            </defs>
            <path d={plain} clipPath={`url(#${clip}-out)`} className="fill-muted-foreground/45 dark:fill-muted-foreground/40" />
            <path d={faded} clipPath={`url(#${clip}-in)`} className="fill-foreground" />
          </svg>
          <SliderIndicator className="bg-foreground/[0.05] dark:bg-foreground/[0.07]" />
          <span
            ref={playhead}
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-brand opacity-0"
          />
          {[labels.start, labels.end].map((label, index) => (
            <SliderThumb
              key={label}
              index={index}
              aria-label={label}
              className="group/handle h-full w-6 cursor-ew-resize touch-none pointer-coarse:w-11"
            >
              <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-foreground" />
              <span className="absolute top-1/2 left-1/2 h-7 w-3 -translate-1/2 rounded-full border border-ring bg-white shadow-xs ring-ring/30 transition-[box-shadow] group-hover/handle:ring-3 group-has-[:focus-visible]/handle:ring-3 group-data-dragging/handle:ring-3" />
            </SliderThumb>
          ))}
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
