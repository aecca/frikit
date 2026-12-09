import { useSyncExternalStore } from "react";
import type { ImageFormat, SizeLimit } from "./intent";
import { choice, type Fields, plainNumber, readLink, shortText, writeLink } from "./link-state";
import type { Lang } from "./paths";
import { isToolId, toolById, toolHref } from "./registry";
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

type PlanLink = { plan: ToolId[]; size: SizeLimit; pages: string; width: number; format: ImageFormat };

const unitBytes: Record<SizeLimit["unit"], number> = { KB: 1_000, MB: 1_000_000 };

const planFields: Fields<PlanLink> = {
  plan: {
    write: (steps) => steps.join(","),
    read: (text) => {
      const steps = text.split(",");
      return steps.length >= 2 && steps.length <= 4 && steps.every(isToolId) ? steps : undefined;
    },
  },
  size: {
    write: ({ value, unit }) => {
      const text = plainNumber(value);
      return text === undefined ? undefined : `${text}${unit}`;
    },
    read: (text) => {
      const match = /^(\d{1,6}(?:\.\d{1,3})?)(KB|MB)$/.exec(text);
      if (!match) return undefined;
      const value = Number(match[1]);
      const unit = match[2] === "MB" ? "MB" : "KB";
      return value > 0 ? { value, unit, bytes: Math.round(value * unitBytes[unit]) } : undefined;
    },
  },
  pages: shortText(60, (text) => /^\d+(?:-\d+)?(?:, ?\d+(?:-\d+)?)*$/.test(text)),
  width: {
    write: (width) => plainNumber(width),
    read: (text) => {
      const width = /^\d{2,5}$/.test(text) ? Number(text) : 0;
      return width >= 16 && width <= 16000 ? width : undefined;
    },
  },
  format: choice(["jpeg", "png", "webp", "avif"]),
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

export function planLink(plan: Plan) {
  return writeLink(planFields, { plan: plan.steps, size: plan.size, pages: plan.pages, width: plan.width, format: plan.format }, "en");
}

export function planHref(plan: Plan, lang: Lang) {
  return `${toolHref(toolById(plan.steps[0]), lang)}#${planLink(plan)}`;
}

export function readPlan(fragment: string): Plan | undefined {
  const { plan: steps, ...rest } = readLink(planFields, fragment, "en");
  return steps ? { steps, ...rest } : undefined;
}

export function startPlan(plan: Plan, current = 0) {
  active = { ...plan, current };
  notify();
}

function dropPlanLink() {
  if (typeof window === "undefined" || !readPlan(window.location.hash)) return;
  const { pathname, search } = window.location;
  try {
    window.history.replaceState(window.history.state, "", `${pathname}${search}`);
  } catch {
    return;
  }
}

export function clearPlan() {
  dropPlanLink();
  if (!active) return;
  active = null;
  notify();
}

export function adoptPlan(id: ToolId, fragment: string) {
  const plan = readPlan(fragment);
  const current = plan ? plan.steps.indexOf(id) : -1;
  if (!plan || current < 0) return;
  if (active?.current === current && planLink(active) === planLink(plan)) return;
  startPlan(plan, current);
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
