import { cn } from "cn";
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import type { Cutout } from "~/lib/background/worker";
import { decodeImage } from "~/lib/image";
import { checkers, fitStage, stage } from "~/lib/stage";
import { type Brush, brushSpacing, type Spot, stampsBetween, type Stroke, strokeStamps } from "./logic";

type Layers = { base: ImageBitmap; source: OffscreenCanvas };
type Painter = { reset: (strokes: Stroke[]) => void; stamp: (brush: Brush, size: number, spot: Spot) => void };

const tipSide = 256;

function context2d(canvas: OffscreenCanvas) {
  const paint = canvas.getContext("2d");
  if (!paint) throw new Error("2d context unavailable");
  return paint;
}

function brushTip() {
  const tip = new OffscreenCanvas(tipSide, tipSide);
  const paint = context2d(tip);
  const gradient = paint.createRadialGradient(tipSide / 2, tipSide / 2, 0, tipSide / 2, tipSide / 2, tipSide / 2);
  gradient.addColorStop(0, "#000");
  gradient.addColorStop(0.55, "#000");
  gradient.addColorStop(1, "rgb(0 0 0 / 0)");
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, tipSide, tipSide);
  return tip;
}

function createPainter(target: CanvasRenderingContext2D, layers: Layers): Painter {
  const tip = brushTip();
  const scratch = new OffscreenCanvas(1, 1);
  const mix = context2d(scratch);

  function stamp(brush: Brush, size: number, spot: Spot) {
    const x = spot.x - size / 2;
    const y = spot.y - size / 2;
    if (brush === "erase") {
      target.globalCompositeOperation = "destination-out";
      target.drawImage(tip, x, y, size, size);
      return;
    }
    const side = Math.ceil(size);
    if (scratch.width !== side) {
      scratch.width = side;
      scratch.height = side;
    }
    mix.globalCompositeOperation = "copy";
    mix.drawImage(tip, 0, 0, size, size);
    mix.globalCompositeOperation = "source-in";
    mix.drawImage(layers.source, x, y, size, size, 0, 0, size, size);
    target.globalCompositeOperation = "source-over";
    target.drawImage(scratch, x, y);
  }

  function reset(strokes: Stroke[]) {
    target.globalCompositeOperation = "copy";
    target.drawImage(layers.base, 0, 0);
    for (const stroke of strokes) for (const spot of strokeStamps(stroke)) stamp(stroke.brush, stroke.size, spot);
  }

  return { reset, stamp };
}

async function loadLayers(file: File, cutout: Cutout): Promise<Layers> {
  const [base, original] = await Promise.all([createImageBitmap(cutout.blob), decodeImage(file)]);
  const source = new OffscreenCanvas(cutout.width, cutout.height);
  const paint = context2d(source);
  paint.imageSmoothingQuality = "high";
  paint.drawImage(original, 0, 0, cutout.width, cutout.height);
  original.close();
  return { base, source };
}

export function TouchUp({
  file,
  cutout,
  cutoutUrl,
  preview,
  surface,
  brush,
  size,
  strokes,
  canvasRef,
  label,
  onStroke,
}: {
  file: File;
  cutout: Cutout;
  cutoutUrl: string;
  preview?: string;
  surface: "checkers" | string;
  brush: Brush;
  size: number;
  strokes: Stroke[];
  canvasRef: RefObject<HTMLCanvasElement | null>;
  label: string;
  onStroke: (stroke: Stroke) => void;
}) {
  const [layers, setLayers] = useState<Layers | null>(null);
  const painter = useRef<Painter | null>(null);
  const live = useRef<Stroke | null>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    let loaded: Layers | null = null;
    loadLayers(file, cutout).then(
      (result) => {
        loaded = result;
        if (alive) setLayers(result);
        else result.base.close();
      },
      () => undefined,
    );
    return () => {
      alive = false;
      loaded?.base.close();
    };
  }, [file, cutout]);

  useEffect(() => {
    const target = canvasRef.current?.getContext("2d");
    painter.current = target && layers ? createPainter(target, layers) : null;
  }, [canvasRef, layers]);

  useEffect(() => {
    painter.current?.reset(strokes);
  }, [layers, strokes]);

  function spotAt(event: { clientX: number; clientY: number }, canvas: HTMLCanvasElement): Spot {
    const box = canvas.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * canvas.width) / box.width, y: ((event.clientY - box.top) * canvas.height) / box.height };
  }

  function follow(event: PointerEvent<HTMLCanvasElement>) {
    const element = ring.current;
    if (!element || event.pointerType === "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    element.style.left = `${event.clientX - box.left}px`;
    element.style.top = `${event.clientY - box.top}px`;
    element.style.opacity = "1";
  }

  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || !painter.current) return;
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const spot = spotAt(event, canvas);
    const stroke = { brush, size: (size * canvas.width) / canvas.getBoundingClientRect().width, spots: [spot] };
    live.current = stroke;
    painter.current.stamp(stroke.brush, stroke.size, spot);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    follow(event);
    const stroke = live.current;
    const paint = painter.current;
    if (!stroke || !paint) return;
    const canvas = event.currentTarget;
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const each of coalesced.length > 0 ? coalesced : [event.nativeEvent]) {
      const spot = spotAt(each, canvas);
      const last = stroke.spots[stroke.spots.length - 1];
      for (const stamp of stampsBetween(last, spot, brushSpacing(stroke.size))) paint.stamp(stroke.brush, stroke.size, stamp);
      stroke.spots.push(spot);
    }
  }

  function up() {
    const stroke = live.current;
    live.current = null;
    if (stroke) onStroke(stroke);
  }

  function leave() {
    if (ring.current) ring.current.style.opacity = "0";
  }

  return (
    <div className={stage}>
      <div
        className={cn("relative overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", surface === "checkers" && ["bg-card", checkers])}
        style={{ ...fitStage(cutout.width / cutout.height), backgroundColor: surface === "checkers" ? undefined : surface }}
      >
        {brush === "restore" && preview && (
          <img src={preview} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-contain opacity-35" />
        )}
        {!layers && <img src={cutoutUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-contain" />}
        <canvas
          ref={canvasRef}
          width={cutout.width}
          height={cutout.height}
          aria-label={label}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={leave}
          className={cn("absolute inset-0 size-full touch-none", layers ? "cursor-none" : "invisible")}
        />
        <div
          ref={ring}
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 -translate-1/2 rounded-full border border-white opacity-0 shadow-[0_0_0_1px_oklch(0_0_0/45%)]"
          style={{ width: size, height: size }}
        />
      </div>
    </div>
  );
}
