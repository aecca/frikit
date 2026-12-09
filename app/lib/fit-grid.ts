import { type CSSProperties, type Ref, type RefCallback, useCallback, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";

export type FitArea = {
  count: number;
  width: number;
  height: number;
  aspect: number;
  extra: number;
  gapX: number;
  gapY: number;
  min: number;
  max: number;
};

export type Fit = { columns: number; size: number };

export function fitGrid({ count, width, height, aspect, extra, gapX, gapY, min, max }: FitArea): Fit {
  const total = Math.max(1, Math.round(count));
  let best: (Fit & { empty: number }) | null = null;
  for (let columns = 1; columns <= total; columns += 1) {
    const rows = Math.ceil(total / columns);
    const byWidth = (width - (columns - 1) * gapX) / columns;
    const byHeight = ((height - (rows - 1) * gapY) / rows - extra) * aspect;
    const size = Math.floor(Math.min(byWidth, byHeight, max));
    const empty = columns * rows - total;
    if (!best || size > best.size || (size === best.size && empty < best.empty)) best = { columns, size, empty };
  }
  if (best && best.size >= min) return { columns: best.columns, size: best.size };
  const columns = Math.max(1, Math.floor((width + gapX) / (min + gapX)));
  return { columns, size: Math.max(1, Math.floor((width - (columns - 1) * gapX) / columns)) };
}

export function smallestCell(width: number) {
  if (width >= 1000) return 136;
  return width >= 480 ? 112 : 96;
}

function pixels(value: string) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function useFitGrid({ aspect, max = 600 }: { aspect: number; max?: number }) {
  const list = useRef<HTMLElement | null>(null);
  const probe = useRef<HTMLLIElement | null>(null);
  const [fit, setFit] = useState<Fit | null>(null);
  const [element, setElement] = useState<HTMLElement | null>(null);

  const measure = useEffectEvent(() => {
    const element = list.current;
    const height = probe.current?.offsetHeight ?? 0;
    const width = element?.clientWidth ?? 0;
    if (!element || height === 0 || width === 0) return;
    const items = [...element.children].filter(
      (child): child is HTMLElement => child !== probe.current && child instanceof HTMLElement && child.getClientRects().length > 0,
    );
    const first = items[0];
    if (!first) return;
    const style = getComputedStyle(element);
    const next = fitGrid({
      count: items.length,
      width,
      height,
      aspect,
      extra: Math.max(0, Math.round(first.offsetHeight - first.offsetWidth / aspect)),
      gapX: pixels(style.columnGap),
      gapY: pixels(style.rowGap),
      min: smallestCell(width),
      max,
    });
    setFit((current) => (current && current.columns === next.columns && Math.abs(current.size - next.size) <= 2 ? current : next));
  });

  useLayoutEffect(() => {
    if (!element) return;
    measure();
    const sizes = new ResizeObserver(() => measure());
    const children = new MutationObserver(() => measure());
    sizes.observe(element);
    if (probe.current) sizes.observe(probe.current);
    children.observe(element, { childList: true });
    return () => {
      sizes.disconnect();
      children.disconnect();
    };
  }, [element]);

  useLayoutEffect(() => measure(), [aspect, max]);

  const listRef = useCallback((node: HTMLElement | null) => {
    list.current = node;
    setElement(node);
  }, []);
  const style = useMemo<CSSProperties | undefined>(
    () => (fit ? { gridTemplateColumns: `repeat(${fit.columns}, ${fit.size}px)`, justifyContent: "center" } : undefined),
    [fit],
  );
  return { listRef, probeRef: probe, style };
}

export function useJoinedRef<T>(first: RefCallback<T>, second: Ref<T> | undefined) {
  return useMemo<RefCallback<T>>(
    () => (element) => {
      first(element);
      if (typeof second === "function") {
        const cleanup = second(element);
        return () => {
          first(null);
          if (typeof cleanup === "function") cleanup();
          else second(null);
        };
      }
      if (second) second.current = element;
      return () => {
        first(null);
        if (second) second.current = null;
      };
    },
    [first, second],
  );
}
