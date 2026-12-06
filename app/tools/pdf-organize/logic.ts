import { degrees } from "pdf-lib";
import { copyPagesWithLinks, loadPdf, newPdf, normalizeRotation, rotationOf } from "~/lib/pdf-edit";

export type PagePlan = { index: number; rotation: number };

export type PlanNotice =
  | { kind: "moved"; pages: number[]; position: number; total: number }
  | { kind: "removed"; pages: number[] }
  | { kind: "turned"; pages: number[]; rotation: number }
  | { kind: "undone" }
  | { kind: "redone" }
  | { kind: "restored" };

export type PlanState = {
  count: number;
  plan: PagePlan[];
  selected: ReadonlySet<number>;
  anchor: number | null;
  past: PagePlan[][];
  future: PagePlan[][];
  notice: PlanNotice | null;
  focus: { page: number } | null;
  lifted: { pages: number[]; plan: PagePlan[] } | null;
};

export type PlanChange =
  | { type: "select"; page: number; range: boolean }
  | { type: "choose"; pages: readonly number[] }
  | { type: "turn"; by: number; page?: number }
  | { type: "remove"; page?: number }
  | { type: "shift"; by: -1 | 1; page?: number }
  | { type: "lift"; page: number }
  | { type: "hover"; over: number }
  | { type: "drop" }
  | { type: "cancel" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" };

const historyLimit = 100;

export function originalPlan(count: number): PagePlan[] {
  return Array.from({ length: count }, (_, index) => ({ index, rotation: 0 }));
}

export function isOriginal(plan: readonly PagePlan[], count: number) {
  return plan.length === count && plan.every((page, position) => page.index === position && normalizeRotation(page.rotation) === 0);
}

export function startPlan(count: number): PlanState {
  return {
    count,
    plan: originalPlan(count),
    selected: new Set(),
    anchor: null,
    past: [],
    future: [],
    notice: null,
    focus: null,
    lifted: null,
  };
}

export function shiftPages(plan: readonly PagePlan[], pages: ReadonlySet<number>, by: -1 | 1) {
  const next = [...plan];
  const last = next.length - 1;
  let moved = false;
  for (let step = 0; step <= last; step += 1) {
    const position = by < 0 ? step : last - step;
    const other = position + by;
    if (other < 0 || other > last || !pages.has(next[position].index) || pages.has(next[other].index)) continue;
    [next[position], next[other]] = [next[other], next[position]];
    moved = true;
  }
  return moved ? next : null;
}

export function gatherPages(plan: readonly PagePlan[], pages: readonly number[], over: number) {
  const group = new Set(pages);
  const target = plan.findIndex((item) => item.index === over);
  if (target < 0 || group.has(over)) return null;
  const first = plan.findIndex((item) => group.has(item.index));
  const moving = plan.filter((item) => group.has(item.index));
  const rest = plan.filter((item) => !group.has(item.index));
  const at = rest.findIndex((item) => item.index === over) + (first < target ? 1 : 0);
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

function sameOrder(a: readonly PagePlan[], b: readonly PagePlan[]) {
  return a.length === b.length && a.every((item, position) => item.index === b[position].index);
}

function present(selected: ReadonlySet<number>, plan: readonly PagePlan[]) {
  const pages = new Set(plan.map((item) => item.index));
  return new Set([...selected].filter((page) => pages.has(page)));
}

function targetsOf(state: PlanState, page?: number): ReadonlySet<number> {
  return page !== undefined && !state.selected.has(page) ? new Set([page]) : state.selected;
}

function commit(state: PlanState, plan: PagePlan[], changes: Partial<PlanState>): PlanState {
  return { ...state, ...changes, plan, past: [...state.past, state.plan].slice(-historyLimit), future: [] };
}

function select(state: PlanState, page: number, range: boolean): PlanState {
  const to = state.plan.findIndex((item) => item.index === page);
  if (to < 0) return state;
  const selected = new Set(state.selected);
  const from = state.anchor === null ? -1 : state.plan.findIndex((item) => item.index === state.anchor);
  if (range && from >= 0) {
    for (const item of state.plan.slice(Math.min(from, to), Math.max(from, to) + 1)) selected.add(item.index);
  } else if (selected.has(page)) {
    selected.delete(page);
  } else {
    selected.add(page);
  }
  return { ...state, selected, anchor: page, focus: null };
}

function turn(state: PlanState, by: number, page?: number): PlanState {
  const targets = targetsOf(state, page);
  const turned = state.plan.filter((item) => targets.has(item.index));
  if (turned.length === 0) return state;
  const plan = state.plan.map((item) => (targets.has(item.index) ? { ...item, rotation: item.rotation + by } : item));
  const rotation = normalizeRotation(turned[0].rotation + by);
  return commit(state, plan, { notice: { kind: "turned", pages: turned.map((item) => item.index), rotation }, focus: null });
}

function remove(state: PlanState, page?: number): PlanState {
  const targets = targetsOf(state, page);
  const plan = state.plan.filter((item) => !targets.has(item.index));
  if (plan.length === state.plan.length || plan.length === 0) return state;
  const removed = state.plan.filter((item) => targets.has(item.index)).map((item) => item.index);
  const position = page === undefined ? -1 : state.plan.findIndex((item) => item.index === page);
  const before = state.plan.slice(0, Math.max(0, position)).filter((item) => !targets.has(item.index)).length;
  return commit(state, plan, {
    selected: present(state.selected, plan),
    anchor: null,
    notice: { kind: "removed", pages: removed },
    focus: position < 0 ? null : { page: plan[Math.min(before, plan.length - 1)].index },
  });
}

function shift(state: PlanState, by: -1 | 1, page?: number): PlanState {
  const targets = targetsOf(state, page);
  const plan = shiftPages(state.plan, targets, by);
  if (!plan) return state;
  const moved = plan.filter((item) => targets.has(item.index)).map((item) => item.index);
  const position = plan.findIndex((item) => targets.has(item.index));
  return commit(state, plan, {
    notice: { kind: "moved", pages: moved, position, total: plan.length },
    focus: page === undefined ? null : { page },
  });
}

function lift(state: PlanState, page: number): PlanState {
  if (state.lifted || !state.plan.some((item) => item.index === page)) return state;
  const group = state.selected.has(page) && state.selected.size > 1;
  const pages = group ? state.plan.filter((item) => state.selected.has(item.index)).map((item) => item.index) : [page];
  return { ...state, lifted: { pages, plan: state.plan }, focus: null };
}

function drop(state: PlanState): PlanState {
  const { lifted } = state;
  if (!lifted) return state;
  if (sameOrder(lifted.plan, state.plan)) return { ...state, lifted: null };
  const position = state.plan.findIndex((item) => item.index === lifted.pages[0]);
  return {
    ...state,
    lifted: null,
    past: [...state.past, lifted.plan].slice(-historyLimit),
    future: [],
    notice: { kind: "moved", pages: lifted.pages, position, total: state.plan.length },
  };
}

function travel(state: PlanState, back: boolean): PlanState {
  const stack = back ? state.past : state.future;
  const plan = back ? stack.at(-1) : stack[0];
  if (!plan || state.lifted) return state;
  return {
    ...state,
    plan,
    past: back ? state.past.slice(0, -1) : [...state.past, state.plan],
    future: back ? [state.plan, ...state.future] : state.future.slice(1),
    selected: present(state.selected, plan),
    notice: { kind: back ? "undone" : "redone" },
    focus: null,
  };
}

export function changePlan(state: PlanState, change: PlanChange): PlanState {
  switch (change.type) {
    case "select":
      return select(state, change.page, change.range);
    case "choose":
      return { ...state, selected: present(new Set(change.pages), state.plan), anchor: null };
    case "turn":
      return turn(state, change.by, change.page);
    case "remove":
      return remove(state, change.page);
    case "shift":
      return shift(state, change.by, change.page);
    case "lift":
      return lift(state, change.page);
    case "hover": {
      const plan = state.lifted ? gatherPages(state.plan, state.lifted.pages, change.over) : null;
      return plan && !sameOrder(plan, state.plan) ? { ...state, plan } : state;
    }
    case "drop":
      return drop(state);
    case "cancel":
      return state.lifted ? { ...state, plan: state.lifted.plan, lifted: null } : state;
    case "undo":
      return travel(state, true);
    case "redo":
      return travel(state, false);
    case "reset":
      if (isOriginal(state.plan, state.count)) return state;
      return commit(state, originalPlan(state.count), { notice: { kind: "restored" }, focus: { page: 0 } });
  }
}

export async function organizePdf(source: Uint8Array, plan: readonly PagePlan[]) {
  const original = await loadPdf(source);
  const sourcePages = original.getPages();
  const indices = plan.map((page) => page.index);
  const rotations = plan.map((page) => normalizeRotation(rotationOf(sourcePages[page.index]) + page.rotation));
  const output = await newPdf();
  const pages = await copyPagesWithLinks(output, original, indices);
  pages.forEach((page, position) => {
    page.setRotation(degrees(rotations[position]));
    output.addPage(page);
  });
  return output.save();
}
