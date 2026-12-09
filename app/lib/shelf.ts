import { useSyncExternalStore } from "react";
import { kept } from "./place";
import { isToolId } from "./registry";
import type { ToolId } from "./types";

type Visit = { id: ToolId; at: number };

export type Shelf = { recent: Visit[]; starred: ToolId[] };

const key = "frikit:shelf";
const empty: Shelf = { recent: [], starred: [] };
const listeners = new Set<() => void>();
let current: Shelf | undefined;

function parse(raw: string | null): Shelf {
  if (!raw) return empty;
  try {
    const value = JSON.parse(raw) as Partial<Shelf>;
    return {
      recent: (value.recent ?? []).filter((visit) => isToolId(visit.id) && Number.isFinite(visit.at)),
      starred: (value.starred ?? []).filter(isToolId),
    };
  } catch {
    return empty;
  }
}

function read() {
  current ??= parse(kept().getItem(key));
  return current;
}

function write(change: (shelf: Shelf) => Shelf) {
  current = change(read());
  try {
    kept().setItem(key, JSON.stringify(current));
  } catch {}
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const sync = (event: StorageEvent) => {
    if (event.key !== key) return;
    current = parse(event.newValue);
    listener();
  };
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}

export function reloadShelf() {
  current = undefined;
  for (const listener of listeners) listener();
}

export function useShelf() {
  return useSyncExternalStore(subscribe, read, () => empty);
}

export function rememberVisit(id: ToolId) {
  write((shelf) => ({ ...shelf, recent: [{ id, at: Date.now() }, ...shelf.recent.filter((visit) => visit.id !== id)].slice(0, 6) }));
}

export function toggleStar(id: ToolId) {
  write((shelf) => ({
    ...shelf,
    starred: shelf.starred.includes(id) ? shelf.starred.filter((other) => other !== id) : [...shelf.starred, id],
  }));
}
