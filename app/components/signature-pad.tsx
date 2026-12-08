import { type PointerEvent as ReactPointerEvent, useEffect, useEffectEvent, useRef } from "react";
import { EraserIcon, Undo2Icon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { paintStrokes, type Stroke } from "~/lib/signature";

function repaint(element: HTMLCanvasElement, strokes: Stroke[]) {
  const context = element.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, element.width, element.height);
  paintStrokes(context, strokes, element.width);
}

export function SignaturePad({ strokes, onStrokesChange }: { strokes: Stroke[]; onStrokesChange: (strokes: Stroke[]) => void }) {
  const t = useMessages().components.signature;
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ pointer: number; stroke: Stroke } | null>(null);

  function redraw() {
    const element = canvas.current;
    if (element) repaint(element, drawing.current ? [...strokes, drawing.current.stroke] : strokes);
  }

  const fit = useEffectEvent((element: HTMLCanvasElement) => {
    const ratio = window.devicePixelRatio || 1;
    element.width = Math.round(element.clientWidth * ratio);
    element.height = Math.round(element.clientHeight * ratio);
    redraw();
  });

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => fit(element));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (element) repaint(element, strokes);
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
    onStrokesChange([...strokes, current.stroke]);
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
