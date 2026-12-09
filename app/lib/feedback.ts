import { useSyncExternalStore } from "react";
import { kept } from "./place";
import type { ToolId } from "./types";

export type Vote = "yes" | "no";

const remembered = new Map<ToolId, Vote>();
const listeners = new Set<() => void>();

const storageKey = (tool: ToolId) => `frikit:feedback:${tool}`;

export function readVote(tool: ToolId): Vote | null {
  const known = remembered.get(tool);
  if (known) return known;
  try {
    const stored = kept().getItem(storageKey(tool));
    return stored === "yes" || stored === "no" ? stored : null;
  } catch {
    return null;
  }
}

export function saveVote(tool: ToolId, vote: Vote) {
  remembered.set(tool, vote);
  for (const listener of listeners) listener();
  try {
    kept().setItem(storageKey(tool), vote);
  } catch {
    return;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVote(tool: ToolId) {
  return useSyncExternalStore(
    subscribe,
    () => readVote(tool),
    () => null,
  );
}
