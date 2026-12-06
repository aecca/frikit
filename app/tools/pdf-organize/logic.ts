import { degrees } from "pdf-lib";
import { moveItem } from "~/lib/files";
import { copyPagesWithLinks, loadPdf, newPdf, normalizeRotation, rotationOf } from "~/lib/pdf-edit";

export type PagePlan = { index: number; rotation: number };

export type PageAction = "left" | "right" | "rotate" | "delete";

export type PlanNotice =
  | { kind: "moved"; page: number; position: number; total: number }
  | { kind: "removed"; page: number }
  | { kind: "turned"; page: number; rotation: number }
  | { kind: "restored" };

export type PlanState = {
  count: number;
  plan: PagePlan[];
  notice: PlanNotice | null;
  focus: { position: number; action: PageAction } | null;
  lifted: { page: number; from: number; plan: PagePlan[] } | null;
};

type PlanChange =
  | { type: "act"; page: number; action: PageAction }
  | { type: "lift"; page: number }
  | { type: "hover"; page: number; over: number }
  | { type: "drop" }
  | { type: "cancel" }
  | { type: "reset" };

export function originalPlan(count: number): PagePlan[] {
  return Array.from({ length: count }, (_, index) => ({ index, rotation: 0 }));
}

export function isOriginal(plan: readonly PagePlan[], count: number) {
  return plan.length === count && plan.every((page, position) => page.index === position && page.rotation === 0);
}

export function startPlan(count: number): PlanState {
  return { count, plan: originalPlan(count), notice: null, focus: null, lifted: null };
}

export function changePlan(state: PlanState, change: PlanChange): PlanState {
  const { plan } = state;
  if (change.type === "reset") {
    return { ...state, plan: originalPlan(state.count), notice: { kind: "restored" }, focus: { position: 0, action: "rotate" } };
  }
  if (change.type === "cancel") return state.lifted ? { ...state, plan: state.lifted.plan, focus: null, lifted: null } : state;
  if (change.type === "drop") {
    const { lifted } = state;
    if (!lifted) return state;
    const position = plan.findIndex((item) => item.index === lifted.page);
    if (position === lifted.from) return { ...state, lifted: null };
    return { ...state, notice: { kind: "moved", page: lifted.page, position, total: plan.length }, lifted: null };
  }
  const position = plan.findIndex((item) => item.index === change.page);
  if (position < 0) return state;
  if (change.type === "lift") return { ...state, lifted: { page: change.page, from: position, plan } };
  if (change.type === "hover") {
    const to = plan.findIndex((item) => item.index === change.over);
    return to < 0 || to === position ? state : { ...state, plan: moveItem(plan, position, to), focus: null };
  }
  if (change.action === "rotate") {
    const rotation = (plan[position].rotation + 90) % 360;
    return {
      ...state,
      plan: plan.map((item, index) => (index === position ? { ...item, rotation } : item)),
      notice: { kind: "turned", page: change.page, rotation },
      focus: null,
    };
  }
  if (change.action === "delete") {
    if (plan.length === 1) return state;
    return {
      ...state,
      plan: plan.filter((_, index) => index !== position),
      notice: { kind: "removed", page: change.page },
      focus: { position: Math.min(position, plan.length - 2), action: "delete" },
    };
  }
  const to = position + (change.action === "left" ? -1 : 1);
  if (to < 0 || to >= plan.length) return state;
  return {
    ...state,
    plan: moveItem(plan, position, to),
    notice: { kind: "moved", page: change.page, position: to, total: plan.length },
    focus: { position: to, action: change.action },
  };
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
