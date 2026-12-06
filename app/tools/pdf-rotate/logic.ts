import { degrees } from "pdf-lib";
import { loadPdf, normalizeRotation, rotationOf } from "~/lib/pdf-edit";

export function addTurn(turn: number, by: number) {
  return normalizeRotation(turn + by);
}

export type TurnNotice = { kind: "page"; page: number; rotation: number } | { kind: "all"; by: number };

export type TurnState = { turns: number[]; notice: TurnNotice | null };

export type TurnChange = { type: "page"; page: number } | { type: "all"; by: number };

export function startTurns(count: number): TurnState {
  return { turns: Array.from({ length: count }, () => 0), notice: null };
}

export function changeTurns(state: TurnState, change: TurnChange): TurnState {
  if (change.type === "all") {
    return { turns: state.turns.map((turn) => addTurn(turn, change.by)), notice: { kind: "all", by: change.by } };
  }
  if (change.page < 0 || change.page >= state.turns.length) return state;
  const rotation = addTurn(state.turns[change.page], 90);
  return {
    turns: state.turns.map((turn, index) => (index === change.page ? rotation : turn)),
    notice: { kind: "page", page: change.page, rotation },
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
