import { degrees } from "pdf-lib";
import { loadPdf, normalizeRotation, rotationOf } from "~/lib/pdf-edit";

export type TurnNotice = { kind: "page"; page: number; rotation: number } | { kind: "pages"; count: number; by: number };

export type TurnState = { turns: number[]; notice: TurnNotice | null };

export type TurnChange = { type: "page"; page: number } | { type: "pages"; pages: readonly number[]; by: number };

export function startTurns(count: number): TurnState {
  return { turns: Array.from({ length: count }, () => 0), notice: null };
}

export function isTurned(turn: number) {
  return normalizeRotation(turn) !== 0;
}

export function changeTurns(state: TurnState, change: TurnChange): TurnState {
  if (change.type === "pages") {
    const chosen = new Set(change.pages.filter((page) => page >= 0 && page < state.turns.length));
    if (chosen.size === 0) return state;
    return {
      turns: state.turns.map((turn, index) => (chosen.has(index) ? turn + change.by : turn)),
      notice: { kind: "pages", count: chosen.size, by: change.by },
    };
  }
  if (change.page < 0 || change.page >= state.turns.length) return state;
  const turn = state.turns[change.page] + 90;
  return {
    turns: state.turns.map((other, index) => (index === change.page ? turn : other)),
    notice: { kind: "page", page: change.page, rotation: normalizeRotation(turn) },
  };
}

export async function rotatePdf(source: Uint8Array, turns: readonly number[]) {
  const document = await loadPdf(source);
  document.getPages().forEach((page, index) => {
    const turn = normalizeRotation(turns[index] ?? 0);
    if (turn !== 0) page.setRotation(degrees(normalizeRotation(rotationOf(page) + turn)));
  });
  return document.save();
}
