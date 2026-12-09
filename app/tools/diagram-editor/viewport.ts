import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type Size = { width: number; height: number };
export type Geometry = { box: Size; content: Size };
export type View = { zoom: number | null; x: number; y: number };

export const fitted: View = { zoom: null, x: 0, y: 0 };
export const zoomStep = 1.25;

const margin = 24;
const largest = 8;
const grown = 2;
const nudge = 48;

export function fitOf({ box, content }: Geometry) {
  if (content.width <= 0 || content.height <= 0 || box.width <= 0 || box.height <= 0) return 1;
  return Math.max(0.02, Math.min(grown, (box.width - margin * 2) / content.width, (box.height - margin * 2) / content.height));
}

export function scaleOf(view: View, geometry: Geometry) {
  return view.zoom ?? fitOf(geometry);
}

function bounded(view: View, geometry: Geometry): View {
  const scale = scaleOf(view, geometry);
  const limit = (content: number, room: number, value: number) => {
    const spare = (content * scale - room) / 2 + margin;
    return spare <= margin ? 0 : Math.min(spare, Math.max(-spare, value));
  };
  return {
    zoom: view.zoom,
    x: limit(geometry.content.width, geometry.box.width, view.x),
    y: limit(geometry.content.height, geometry.box.height, view.y),
  };
}

export function placement(view: View, geometry: Geometry) {
  const scale = scaleOf(view, geometry);
  const width = geometry.content.width * scale;
  const height = geometry.content.height * scale;
  return {
    scale,
    left: (geometry.box.width - width) / 2 + view.x,
    top: (geometry.box.height - height) / 2 + view.y,
    width,
    height,
    overflows: width > geometry.box.width + 1 || height > geometry.box.height + 1,
  };
}

export function zoomed(view: View, geometry: Geometry, next: number, at?: { x: number; y: number }): View {
  const fit = fitOf(geometry);
  const target = Math.min(largest, Math.max(fit, next));
  if (target <= fit * 1.001) return fitted;
  const from = placement(view, geometry);
  const x = at?.x ?? geometry.box.width / 2;
  const y = at?.y ?? geometry.box.height / 2;
  const left = x - ((x - from.left) / from.scale) * target;
  const top = y - ((y - from.top) / from.scale) * target;
  return bounded(
    {
      zoom: target,
      x: left - (geometry.box.width - geometry.content.width * target) / 2,
      y: top - (geometry.box.height - geometry.content.height * target) / 2,
    },
    geometry,
  );
}

export function panned(view: View, geometry: Geometry, dx: number, dy: number): View {
  return bounded({ zoom: view.zoom, x: view.x + dx, y: view.y + dy }, geometry);
}

export function canZoomIn(view: View, geometry: Geometry) {
  return scaleOf(view, geometry) < largest - 0.001;
}

type Gesture = Event & { scale: number; clientX: number; clientY: number };

export function useViewport(content: Size, resetKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View>(fitted);
  const [reset, setReset] = useState(resetKey);
  const geometry: Geometry = { box, content };
  const live = useRef({ geometry, view });

  if (reset !== resetKey) {
    setReset(resetKey);
    setView(fitted);
  }

  useLayoutEffect(() => {
    live.current = { geometry, view };
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let gestureScale = 0;

    const point = (event: { clientX: number; clientY: number }) => {
      const rect = element.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const zoomTo = (scale: (current: number) => number, at?: { x: number; y: number }) =>
      setView((current) => zoomed(current, live.current.geometry, scale(scaleOf(current, live.current.geometry)), at));

    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = Math.max(-50, Math.min(50, event.deltaY));
      zoomTo((scale) => scale * 2 ** (-delta * 0.01), point(event));
    };
    const gestureStart = (event: Event) => {
      event.preventDefault();
      gestureScale = scaleOf(live.current.view, live.current.geometry);
    };
    const gestureChange = (event: Event) => {
      if (gestureScale === 0) return;
      event.preventDefault();
      const gesture = event as Gesture;
      zoomTo(() => gestureScale * gesture.scale, point(gesture));
    };
    const gestureEnd = () => {
      gestureScale = 0;
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pointers.set(event.pointerId, point(event));
      if (pointers.size === 2 || live.current.view.zoom !== null) element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const now = point(event);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const before = Math.hypot(a.x - b.x, a.y - b.y);
        pointers.set(event.pointerId, now);
        const [c, d] = [...pointers.values()];
        const after = Math.hypot(c.x - d.x, c.y - d.y);
        if (before > 0 && after > 0) zoomTo((scale) => scale * (after / before), { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 });
        return;
      }
      pointers.set(event.pointerId, now);
      if (live.current.view.zoom === null) return;
      setView((current) => panned(current, live.current.geometry, now.x - last.x, now.y - last.y));
    };
    const up = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
    };
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const moves: Record<string, [number, number]> = { ArrowLeft: [nudge, 0], ArrowRight: [-nudge, 0], ArrowUp: [0, nudge], ArrowDown: [0, -nudge] };
      if (event.key === "+" || event.key === "=") zoomTo((scale) => scale * zoomStep);
      else if (event.key === "-") zoomTo((scale) => scale / zoomStep);
      else if (event.key === "0") setView(fitted);
      else if (moves[event.key]) setView((current) => panned(current, live.current.geometry, ...moves[event.key]));
      else return;
      event.preventDefault();
    };

    const passive = { passive: false } as const;
    element.addEventListener("wheel", wheel, passive);
    element.addEventListener("gesturestart", gestureStart, passive);
    element.addEventListener("gesturechange", gestureChange, passive);
    element.addEventListener("gestureend", gestureEnd);
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("keydown", key);
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("gesturestart", gestureStart);
      element.removeEventListener("gesturechange", gestureChange);
      element.removeEventListener("gestureend", gestureEnd);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("keydown", key);
    };
  }, []);

  return {
    ref,
    view,
    place: placement(view, geometry),
    canZoomIn: canZoomIn(view, geometry),
    zoomIn: () => setView((current) => zoomed(current, geometry, scaleOf(current, geometry) * zoomStep)),
    zoomOut: () => setView((current) => zoomed(current, geometry, scaleOf(current, geometry) / zoomStep)),
    fit: () => setView(fitted),
  };
}
