import { cn } from "cn";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { XIcon } from "~/components/icons";
import { useMessages } from "~/i18n/context";
import type { Size } from "~/lib/geometry";
import { fitPlacement, heightRatio, type Placement, resizePlacement } from "./logic";
import type { Placed } from "./signature";

const moves = new Map<string, [number, number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);

const grows = new Map<string, number>([
  ["+", 1],
  ["=", 1],
  ["-", -1],
  ["_", -1],
]);

function keyed(key: string, shift: boolean, spot: Placement, signature: Size, page: Size) {
  const step = shift ? 0.05 : 0.01;
  const move = moves.get(key);
  if (move) return fitPlacement({ ...spot, x: spot.x + move[0] * step, y: spot.y + move[1] * step }, signature, page);
  const grow = grows.get(key);
  if (grow) return resizePlacement(spot, spot.width + grow * step, signature, page);
  return null;
}

export function PlacedSignature({
  placed,
  signature,
  url,
  page,
  selected,
  frame,
  onSelect,
  onChange,
  onRemove,
}: {
  placed: Placed;
  signature: Size;
  url: string;
  page: Size;
  selected: boolean;
  frame: RefObject<HTMLDivElement | null>;
  onSelect: (id: string) => void;
  onChange: (id: string, spot: Placement) => void;
  onRemove: (id: string) => void;
}) {
  const t = useMessages().tools["pdf-sign"].ui;
  const spot = fitPlacement(placed.spot, signature, page);
  const height = spot.width * heightRatio(signature, page);

  function drag(event: PointerEvent<HTMLElement>, resizing: boolean) {
    const box = frame.current?.getBoundingClientRect();
    if (!box || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.stopPropagation();
    onSelect(placed.id);
    const target: HTMLElement = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY };
    const controller = new AbortController();
    const { signal } = controller;
    target.setPointerCapture(event.pointerId);
    target.addEventListener(
      "pointermove",
      (moved) => {
        const dx = (moved.clientX - start.x) / box.width;
        const dy = (moved.clientY - start.y) / box.height;
        const next = resizing
          ? resizePlacement(spot, spot.width + dx, signature, page)
          : fitPlacement({ ...spot, x: spot.x + dx, y: spot.y + dy }, signature, page);
        onChange(placed.id, next);
      },
      { signal },
    );
    target.addEventListener("pointerup", () => controller.abort(), { signal });
    target.addEventListener("pointercancel", () => controller.abort(), { signal });
  }

  function press(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove(placed.id);
      return;
    }
    const next = keyed(event.key, event.shiftKey, spot, signature, page);
    if (!next) return;
    event.preventDefault();
    onChange(placed.id, next);
  }

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={t.placed}
      onPointerDown={(event) => drag(event, false)}
      onFocus={() => onSelect(placed.id)}
      onKeyDown={press}
      className={cn(
        "absolute cursor-move touch-none outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
        selected ? "outline-1 outline-foreground/50 outline-dashed" : "hover:outline-1 hover:outline-foreground/30 hover:outline-dashed",
      )}
      style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.width * 100}%`, height: `${height * 100}%` }}
    >
      <img src={url} alt="" draggable={false} className="pointer-events-none size-full" />
      {selected && (
        <>
          <button
            type="button"
            aria-label={t.remove}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onRemove(placed.id)}
            className="absolute -top-3 -right-3 grid size-6 place-items-center rounded-full border bg-background text-foreground shadow-xs pointer-coarse:-top-4 pointer-coarse:-right-4 pointer-coarse:size-8"
          >
            <XIcon className="size-3.5" />
          </button>
          <span
            aria-hidden
            onPointerDown={(event) => drag(event, true)}
            className="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize touch-none rounded-full border border-foreground/50 bg-background pointer-coarse:-right-3 pointer-coarse:-bottom-3 pointer-coarse:size-6"
          />
        </>
      )}
    </div>
  );
}
