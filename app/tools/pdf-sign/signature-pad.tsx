import { EraserIcon, Undo2Icon } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from "react";
import { Button } from "~/components/ui/button";
import type { Point } from "~/lib/geometry";
import type { Lang } from "~/lib/paths";
import { smoothPath } from "./logic";

export type Stroke = Point[];

const ink = "#16181d";
const lineWidth = 0.008;
const exportWidth = 1200;

const texts = {
  es: { pad: "Espacio para dibujar tu firma", hint: "Firma aquí", undo: "Deshacer", clear: "Borrar" },
  pt: { pad: "Espaço para desenhar sua assinatura", hint: "Assine aqui", undo: "Desfazer", clear: "Apagar" },
  en: { pad: "Space to draw your signature", hint: "Sign here", undo: "Undo", clear: "Clear" },
} satisfies Record<Lang, Record<string, string>>;

function paint(context: CanvasRenderingContext2D, strokes: Stroke[], scale: number, offset: Point = { x: 0, y: 0 }) {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = lineWidth * scale;
  context.strokeStyle = ink;
  for (const stroke of strokes) {
    const points = stroke.map((point) => ({ x: (point.x - offset.x) * scale, y: (point.y - offset.y) * scale }));
    context.stroke(new Path2D(smoothPath(points)));
  }
}

export async function signatureImage(strokes: Stroke[]) {
  const points = strokes.flat();
  const margin = lineWidth;
  const left = Math.min(...points.map((point) => point.x)) - margin;
  const top = Math.min(...points.map((point) => point.y)) - margin;
  const right = Math.max(...points.map((point) => point.x)) + margin;
  const bottom = Math.max(...points.map((point) => point.y)) + margin;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((right - left) * exportWidth));
  canvas.height = Math.max(1, Math.round((bottom - top) * exportWidth));
  const context = canvas.getContext("2d");
  if (!context) return null;
  paint(context, strokes, exportWidth, { x: left, y: top });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob && { blob, width: canvas.width, height: canvas.height };
}

export function SignaturePad({
  lang,
  strokes,
  onStrokesChange,
}: {
  lang: Lang;
  strokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
}) {
  const t = texts[lang];
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const latest = useRef(strokes);

  function redraw() {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    context.clearRect(0, 0, element.width, element.height);
    paint(context, drawing.current ? [...latest.current, drawing.current.stroke] : latest.current, element.width);
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      redraw();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    latest.current = strokes;
    redraw();
  }, [strokes]);

  function pointOf(event: PointerEvent) {
    const box = canvas.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.width };
  }

  function start(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (drawing.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    const point = pointOf(event.nativeEvent);
    if (!point) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = { pointer: event.pointerId, stroke: [point] };
    redraw();
  }

  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    const current = drawing.current;
    if (!current || current.pointer !== event.pointerId) return;
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const each of events.length > 0 ? events : [event.nativeEvent]) {
      const point = pointOf(each);
      if (point) current.stroke.push(point);
    }
    redraw();
  }

  function end(event: ReactPointerEvent<HTMLCanvasElement>) {
    const current = drawing.current;
    if (!current || current.pointer !== event.pointerId) return;
    drawing.current = null;
    onStrokesChange([...latest.current, current.stroke]);
  }

  return (
    <div className="grid gap-3">
      <div className="relative aspect-[5/2] w-full overflow-hidden rounded-lg border border-input bg-white">
        {strokes.length === 0 && (
          <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-neutral-400">
            {t.hint}
          </span>
        )}
        <canvas
          ref={canvas}
          role="img"
          aria-label={t.pad}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={strokes.length === 0} onClick={() => onStrokesChange(strokes.slice(0, -1))}>
          <Undo2Icon />
          {t.undo}
        </Button>
        <Button variant="outline" size="sm" disabled={strokes.length === 0} onClick={() => onStrokesChange([])}>
          <EraserIcon />
          {t.clear}
        </Button>
      </div>
    </div>
  );
}
