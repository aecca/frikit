import { type MouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { moveItem } from "./files";

type Session = { touch: boolean; active: boolean; stop: () => void };
type Point = { x: number; y: number };
type Moved = (id: string, position: number, total: number) => void;

type DragOptions = {
  event: ReactPointerEvent<HTMLElement>;
  id: string;
  ids: readonly string[];
  onOrder: (ids: string[]) => void;
  onMoved: Moved;
  onLift: (id: string | null) => void;
  onEnd: (session: Session) => void;
};

const holdDelay = 350;
const scrollEdge = 64;

export const sortHandle = "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none]";

export function orderBy<T extends { id: string }>(items: readonly T[], ids: readonly string[]) {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return [...items].sort((a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length));
}

function lift(handle: HTMLElement, box: DOMRect) {
  const ghost = handle.cloneNode(true);
  if (!(ghost instanceof HTMLElement)) return undefined;
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    top: "0",
    left: "0",
    zIndex: "50",
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: "0",
    opacity: "0.9",
    pointerEvents: "none",
    filter: "drop-shadow(0 10px 18px rgb(0 0 0 / 0.18))",
  });
  document.body.append(ghost);
  return ghost;
}

function scrollSpeed(y: number) {
  const top = Math.min(Math.max(y, 0), window.innerHeight);
  if (top < scrollEdge) return (top - scrollEdge) / 4;
  if (top > window.innerHeight - scrollEdge) return (top - window.innerHeight + scrollEdge) / 4;
  return 0;
}

function idAt(point: Point) {
  return document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-sort-id]")?.dataset.sortId;
}

function drag({ event, id, ids, onOrder, onMoved, onLift, onEnd }: DragOptions): Session {
  const handle = event.currentTarget;
  const box = handle.getBoundingClientRect();
  const touch = event.pointerType === "touch";
  const pointerId = event.pointerId;
  const start = { x: event.clientX, y: event.clientY };
  const pointer = { ...start };
  const original = [...ids];
  const controller = new AbortController();
  const session: Session = { touch, active: false, stop };
  const timer = touch ? window.setTimeout(activate, holdDelay) : 0;
  let order = original;
  let ghost: HTMLElement | undefined;
  let frame = 0;

  function place() {
    ghost?.style.setProperty("translate", `${box.left + pointer.x - start.x}px ${box.top + pointer.y - start.y}px`);
  }

  function activate() {
    session.active = true;
    ghost = lift(handle, box);
    place();
    onLift(id);
    frame = requestAnimationFrame(scroll);
  }

  function hover() {
    const over = idAt(pointer);
    const from = order.indexOf(id);
    const to = over === undefined ? -1 : order.indexOf(over);
    if (from < 0 || to < 0 || to === from) return;
    order = moveItem(order, from, to);
    flushSync(() => onOrder(order));
  }

  function scroll() {
    const speed = scrollSpeed(pointer.y);
    if (speed !== 0) {
      window.scrollBy(0, speed);
      hover();
    }
    frame = requestAnimationFrame(scroll);
  }

  function onMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;
    if (!touch && moveEvent.buttons === 0) return finish(true);
    pointer.x = moveEvent.clientX;
    pointer.y = moveEvent.clientY;
    if (!session.active) {
      const distance = Math.hypot(pointer.x - start.x, pointer.y - start.y);
      if (touch) {
        if (distance > 8) stop();
        return;
      }
      if (distance < 4) return;
      activate();
    }
    place();
    hover();
  }

  function onUp(upEvent: PointerEvent) {
    if (upEvent.pointerId === pointerId) finish(true);
  }

  function onKey(keyEvent: KeyboardEvent) {
    if (keyEvent.key !== "Escape" || !session.active) return;
    keyEvent.preventDefault();
    finish(false);
  }

  function finish(keep: boolean) {
    const { active } = session;
    stop();
    if (!active) return;
    const position = order.indexOf(id);
    if (!keep) onOrder(original);
    else if (position !== original.indexOf(id)) onMoved(id, position + 1, order.length);
  }

  function stop() {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    controller.abort();
    ghost?.remove();
    ghost = undefined;
    onLift(null);
    onEnd(session);
  }

  if (!touch) event.preventDefault();
  const { signal } = controller;
  window.addEventListener("pointermove", onMove, { signal });
  window.addEventListener("pointerup", onUp, { signal });
  window.addEventListener("pointercancel", onUp, { signal });
  window.addEventListener("keydown", onKey, { signal });
  return session;
}

export function useSortable(ids: readonly string[], onOrder: (ids: string[]) => void, onMoved: Moved) {
  const [dragging, setDragging] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  const list = useRef<HTMLElement | null>(null);

  const listRef = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    list.current = element;
    const block = (event: TouchEvent) => {
      if (session.current?.active) event.preventDefault();
    };
    element.addEventListener("touchmove", block, { passive: false });
    return () => {
      element.removeEventListener("touchmove", block);
      session.current?.stop();
      list.current = null;
    };
  }, []);

  function focus(position: number, selector: string) {
    const cells = list.current?.querySelectorAll<HTMLElement>("[data-sort-id]") ?? [];
    const buttons = [...(cells[Math.min(position, cells.length - 1)]?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const enabled = buttons.filter((button) => !button.disabled);
    (enabled.find((button) => button.matches(selector)) ?? enabled[0])?.focus();
  }

  function move(id: string, by: number) {
    const from = ids.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return;
    flushSync(() => onOrder(moveItem(ids, from, to)));
    onMoved(id, to + 1, ids.length);
    focus(to, `[data-move="${by}"]`);
  }

  function menu(event: MouseEvent) {
    if (session.current?.touch) event.preventDefault();
  }

  function grab(event: ReactPointerEvent<HTMLElement>, id: string) {
    if (session.current || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    session.current = drag({
      event,
      id,
      ids,
      onOrder,
      onMoved,
      onLift: setDragging,
      onEnd: (ended) => {
        if (session.current === ended) session.current = null;
      },
    });
  }

  return { listRef, dragging, grab, menu, move, focus };
}
