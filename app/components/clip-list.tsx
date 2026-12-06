import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, XIcon } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import type { Lang } from "~/lib/paths";

type ListedClip = { id: string; name: string; icon: ReactNode; preview?: string; meta: ReactNode };

type Action = "up" | "down" | "remove";

const texts = {
  es: { up: "Subir", down: "Bajar", remove: "Quitar", drag: "Arrastra para cambiar el orden" },
  pt: { up: "Subir", down: "Descer", remove: "Remover", drag: "Arraste para mudar a ordem" },
  en: { up: "Move up", down: "Move down", remove: "Remove", drag: "Drag to change the order" },
} satisfies Record<Lang, Record<string, string>>;

function rowAt(list: HTMLElement, y: number) {
  const rows = [...list.querySelectorAll<HTMLElement>("[data-clip]")];
  if (rows.length === 0) return -1;
  const index = rows.findIndex((row) => y < row.getBoundingClientRect().bottom);
  return index === -1 ? rows.length - 1 : index;
}

export function ClipList({
  lang,
  clips,
  onMove,
  onRemove,
}: {
  lang: Lang;
  clips: ListedClip[];
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}) {
  const t = texts[lang];
  const list = useRef<HTMLUListElement>(null);
  const latest = useRef(clips);
  const focus = useRef<{ id: string; action: Action; index: number } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);

  useEffect(() => {
    latest.current = clips;
    const pending = focus.current;
    if (!pending) return;
    focus.current = null;
    const row = list.current?.querySelector(`[data-clip="${pending.id}"]`);
    const other = pending.action === "up" ? "down" : "up";
    if (row) {
      (row.querySelector<HTMLElement>(`[data-action="${pending.action}"]:enabled`) ?? row.querySelector<HTMLElement>(`[data-action="${other}"]:enabled`))?.focus();
      return;
    }
    const removes = list.current?.querySelectorAll<HTMLElement>('[data-action="remove"]');
    if (removes?.length) removes[Math.min(pending.index, removes.length - 1)].focus();
  }, [clips]);

  useEffect(() => () => stop.current?.(), []);

  function act(action: Action, id: string, index: number) {
    focus.current = { id, action, index };
    if (action === "remove") onRemove(id);
    else onMove(index, action === "up" ? index - 1 : index + 1);
  }

  function grab(event: ReactPointerEvent<HTMLSpanElement>, id: string) {
    if (stop.current || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    const pointer = event.pointerId;
    const origin = latest.current.findIndex((clip) => clip.id === id);
    setDragged(id);

    function move(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointer || !list.current) return;
      const from = latest.current.findIndex((clip) => clip.id === id);
      const to = rowAt(list.current, moveEvent.clientY);
      if (from !== -1 && to !== -1 && to !== from) onMove(from, to);
    }

    function up(upEvent: PointerEvent) {
      if (upEvent.pointerId === pointer) finish();
    }

    function key(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== "Escape") return;
      keyEvent.preventDefault();
      const from = latest.current.findIndex((clip) => clip.id === id);
      if (from !== -1 && from !== origin) onMove(from, origin);
      finish();
    }

    function finish() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      stop.current = null;
      setDragged(null);
    }

    stop.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
  }

  return (
    <ul ref={list} className="divide-y">
      {clips.map((clip, index) => (
        <li
          key={clip.id}
          data-clip={clip.id}
          className={cn("flex items-center gap-3 py-3 transition-opacity", dragged === clip.id && "opacity-50")}
        >
          <span
            aria-hidden
            title={t.drag}
            onPointerDown={(event) => grab(event, clip.id)}
            className={cn(
              "-mx-1 grid h-11 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground select-none hover:text-foreground [&_svg]:size-4",
              dragged && "cursor-grabbing",
            )}
          >
            <GripVerticalIcon />
          </span>
          {clip.preview ? (
            <img src={clip.preview} alt="" draggable={false} className="size-11 shrink-0 rounded-md bg-muted object-cover" />
          ) : (
            <span className="shrink-0 text-muted-foreground [&_svg]:size-5">{clip.icon}</span>
          )}
          <div className="min-w-0 flex-1 [contain:inline-size]">
            <p className="truncate font-medium" title={clip.name}>
              {clip.name}
            </p>
            <div className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">{clip.meta}</div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              data-action="up"
              aria-label={`${t.up}: ${clip.name}`}
              disabled={index === 0}
              onClick={() => act("up", clip.id, index)}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              data-action="down"
              aria-label={`${t.down}: ${clip.name}`}
              disabled={index === clips.length - 1}
              onClick={() => act("down", clip.id, index)}
            >
              <ArrowDownIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              data-action="remove"
              aria-label={`${t.remove}: ${clip.name}`}
              onClick={() => act("remove", clip.id, index)}
            >
              <XIcon />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
