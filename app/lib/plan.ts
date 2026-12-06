import type { SizeLimit } from "./intent";
import type { ToolId } from "./types";

export type Plan = { steps: ToolId[]; size?: SizeLimit; pages?: string };

export type PlanStep = { next?: ToolId; size?: SizeLimit; pages?: string };

let active: (Plan & { current: number }) | null = null;

export function startPlan(plan: Plan) {
  active = { ...plan, current: 0 };
}

export function planStep(id: ToolId | undefined): PlanStep | undefined {
  if (!active || id === undefined || active.steps[active.current] !== id) return undefined;
  return { next: active.steps[active.current + 1], size: active.size, pages: active.pages };
}

export function advancePlan() {
  if (active) active.current += 1;
}
