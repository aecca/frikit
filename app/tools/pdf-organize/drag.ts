import { type Dispatch, type MouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useRef, useState } from "react";
import type { PlanChange } from "./logic";

export type Ghost = { page: number; left: number; top: number; width: number };

type Drag = { touch: boolean; active: boolean; stop: () => void };
type Point = { x: number; y: number };

const holdDelay = 350;
const mouseSlop = 4;
const touchSlop = 8;
const scrollEdge = 64;

function listen(onMove: (event: PointerEvent) => void, onUp: (event: PointerEvent) => void, onKey: (event: KeyboardEvent) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  window.addEventListener("pointermove", onMove, { signal });
  window.addEventListener("pointerup", onUp, { signal });
  window.addEventListener("pointercancel", onUp, { signal });
  window.addEventListener("keydown", onKey, { signal });
  return () => controller.abort();
}

function pageAt(grid: HTMLElement | null, point: Point) {
  const cell = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-page]");
  return cell && grid?.contains(cell) ? Number(cell.dataset.page) : null;
}

function scrollSpeed(y: number) {
  const height = window.innerHeight;
  const clamped = Math.min(Math.max(y, 0), height);
  if (clamped < scrollEdge) return clamped - scrollEdge;
  if (clamped > height - scrollEdge) return clamped - height + scrollEdge;
  return 0;
}

export function useDragPages(dispatch: Dispatch<PlanChange>) {
  const grid = useRef<HTMLUListElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const dropped = useRef(false);
  const ghostElement = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);

  const gridRef = useCallback((element: HTMLUListElement | null) => {
    grid.current = element;
    if (!element) return;
    const block = (event: TouchEvent) => {
      if (drag.current?.active) event.preventDefault();
    };
    element.addEventListener("touchmove", block, { passive: false });
    return () => {
      element.removeEventListener("touchmove", block);
      drag.current?.stop();
      grid.current = null;
    };
  }, []);

  const preventMenu = useCallback((event: MouseEvent) => {
    if (drag.current?.touch) event.preventDefault();
  }, []);

  const consumeDrop = useCallback(() => {
    const was = dropped.current;
    dropped.current = false;
    return was;
  }, []);

  const grab = useCallback(
    (event: ReactPointerEvent<HTMLElement>, page: number) => {
      if (drag.current || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      const touch = event.pointerType === "touch";
      const box = event.currentTarget.getBoundingClientRect();
      const pointerId = event.pointerId;
      const start = { x: event.clientX, y: event.clientY };
      const pointer = { ...start };
      const offset = { x: start.x - box.left, y: start.y - box.top };
      const current: Drag = { touch, active: false, stop };
      let frame = 0;
      const timer = touch ? window.setTimeout(activate, holdDelay) : 0;
      let unbind = () => {};

      function activate() {
        current.active = true;
        dispatch({ type: "lift", page });
        setGhost({ page, left: pointer.x - offset.x, top: pointer.y - offset.y, width: box.width });
        frame = requestAnimationFrame(scroll);
      }

      function hover() {
        const over = pageAt(grid.current, pointer);
        if (over !== null && over !== page) dispatch({ type: "hover", over });
      }

      function scroll() {
        const speed = scrollSpeed(pointer.y);
        if (speed !== 0) {
          window.scrollBy(0, speed / 4);
          hover();
        }
        frame = requestAnimationFrame(scroll);
      }

      function follow() {
        ghostElement.current?.style.setProperty("translate", `${pointer.x - offset.x}px ${pointer.y - offset.y}px`);
        hover();
      }

      function wait() {
        const distance = Math.hypot(pointer.x - start.x, pointer.y - start.y);
        if (touch) {
          if (distance > touchSlop) stop();
          return;
        }
        if (distance >= mouseSlop) {
          activate();
          follow();
        }
      }

      function onMove(moveEvent: PointerEvent) {
        if (moveEvent.pointerId !== pointerId) return;
        if (!touch && moveEvent.buttons === 0) {
          finish(true);
          return;
        }
        pointer.x = moveEvent.clientX;
        pointer.y = moveEvent.clientY;
        if (current.active) follow();
        else wait();
      }

      function onUp(upEvent: PointerEvent) {
        if (upEvent.pointerId === pointerId) finish(true);
      }

      function onKey(keyEvent: KeyboardEvent) {
        if (keyEvent.key !== "Escape") return;
        keyEvent.preventDefault();
        finish(false);
      }

      function finish(keep: boolean) {
        const { active } = current;
        stop();
        setGhost(null);
        if (!active) return;
        dropped.current = true;
        window.setTimeout(() => {
          dropped.current = false;
        }, 0);
        dispatch({ type: keep ? "drop" : "cancel" });
      }

      function stop() {
        window.clearTimeout(timer);
        cancelAnimationFrame(frame);
        unbind();
        if (drag.current === current) drag.current = null;
      }

      drag.current = current;
      unbind = listen(onMove, onUp, onKey);
    },
    [dispatch],
  );

  return { grid, gridRef, ghost, ghostElement, grab, preventMenu, consumeDrop };
}
