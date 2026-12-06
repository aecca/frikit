import { useSyncExternalStore } from "react";
import type { ImageFormat, SizeLimit } from "./intent";
import type { ToolId } from "./types";

export type Plan = {
  steps: ToolId[];
  size?: SizeLimit;
  pages?: string;
  width?: number;
  format?: ImageFormat;
};

export type ActivePlan = Plan & { current: number };

export type PlanStep = {
  next?: ToolId;
  size?: SizeLimit;
  pages?: string;
  width?: number;
  format?: ImageFormat;
};

let active: ActivePlan | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return active;
}

export function startPlan(plan: Plan) {
  active = { ...plan, current: 0 };
  notify();
}

export function clearPlan() {
  if (!active) return;
  active = null;
  notify();
}

export function planStep(id: ToolId | undefined): PlanStep | undefined {
  if (!active || id === undefined || active.steps[active.current] !== id) return undefined;
  return {
    next: active.steps[active.current + 1],
    size: active.size,
    pages: active.pages,
    width: active.width,
    format: active.format,
  };
}

export function advancePlan() {
  if (!active) return;
  active = { ...active, current: active.current + 1 };
  notify();
}

export function useActivePlan(id: ToolId): ActivePlan | null {
  const current = useSyncExternalStore(subscribe, getSnapshot, () => null);
  if (!current || current.steps.length < 2 || current.steps[current.current] !== id) return null;
  return current;
}
