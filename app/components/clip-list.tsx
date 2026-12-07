import { cn } from "cn";
import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { useObjectUrl } from "~/lib/object-url";

type ListedClip = { id: string; name: string; icon: ReactNode; preview?: Blob | null; meta: ReactNode };

type Action = "up" | "down" | "remove";

function rows(list: HTMLElement) {
  return [...list.querySelectorAll<HTMLElement>("[data-clip]")];
}

function rowAt(list: HTMLElement, y: number) {
  const all = rows(list);
  if (all.length === 0) return -1;
  const index = all.findIndex((row) => y < row.getBoundingClientRect().bottom);
  return index === -1 ? all.length - 1 : index;
}

function rowOf(list: HTMLElement, id: string) {
  return rows(list).findIndex((row) => row.dataset.clip === id);
}

function ClipIcon({ clip }: { clip: ListedClip }) {
  const preview = useObjectUrl(clip.preview ?? null);
  if (preview) return <img src={preview} alt="" draggable={false} className="size-11 shrink-0 rounded-md bg-muted object-cover" />;
  return <span className="shrink-0 text-muted-foreground [&_svg]:size-5">{clip.icon}</span>;
}

export function ClipList({
  clips,
  onMove,
  onRemove,
}: {
  clips: ListedClip[];
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}) {
  const t = useMessages().components.clipList;
  const list = useRef<HTMLUListElement>(null);
  const stop = useRef<(() => void) | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);

  useEffect(() => () => stop.current?.(), []);

  function act(action: Action, id: string, index: number) {
    flushSync(() => {
      if (action === "remove") onRemove(id);
      else onMove(index, action === "up" ? index - 1 : index + 1);
    });
    const row = list.current?.querySelector(`[data-clip="${id}"]`);
    const other = action === "up" ? "down" : "up";
    if (row) {
      (row.querySelector<HTMLElement>(`[data-action="${action}"]:enabled`) ?? row.querySelector<HTMLElement>(`[data-action="${other}"]:enabled`))?.focus();
      return;
    }
    const removes = list.current?.querySelectorAll<HTMLElement>('[data-action="remove"]');
    if (removes?.length) removes[Math.min(index, removes.length - 1)].focus();
  }

  function grab(event: ReactPointerEvent<HTMLSpanElement>, id: string) {
    if (stop.current || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    const pointer = event.pointerId;
    const origin = clips.findIndex((clip) => clip.id === id);
    setDragged(id);

    function move(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointer || !list.current) return;
      const from = rowOf(list.current, id);
      const to = rowAt(list.current, moveEvent.clientY);
      if (from !== -1 && to !== -1 && to !== from) onMove(from, to);
    }

    function up(upEvent: PointerEvent) {
      if (upEvent.pointerId === pointer) finish();
    }

    function key(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== "Escape") return;
      keyEvent.preventDefault();
      const from = list.current ? rowOf(list.current, id) : -1;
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
          <ClipIcon clip={clip} />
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
