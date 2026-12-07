import { describe, expect, it } from "vitest";
import {
  emptyHistory,
  historyReducer,
  type HistoryState,
  minSide,
  moveBox,
  normalizeBox,
  pixelateImageData,
  placeRegion,
  type RedactRegion,
  redactedFileName,
  removeRegion,
  resizeBox,
  restyleRegion,
} from "./logic";

const zone: RedactRegion = { id: "a", mode: "blur", strength: 55, color: "#111111", x: 0.2, y: 0.3, width: 0.4, height: 0.2 };

describe("photo-blur boxes", () => {
  it("normalizes and clamps dragged coordinates in any direction", () => {
    expect(normalizeBox(0.8, 0.7, 0.2, 0.1)).toEqual({ x: 0.2, y: 0.1, width: 0.6000000000000001, height: 0.6 });
    expect(normalizeBox(-0.5, 0.2, 1.4, 1.2)).toEqual({ x: 0, y: 0.2, width: 1, height: 0.8 });
  });

  it("moves a box without letting it leave the photo", () => {
    expect(moveBox(zone, 0.1, -0.1)).toEqual({ x: 0.30000000000000004, y: 0.19999999999999998, width: 0.4, height: 0.2 });
    expect(moveBox(zone, 2, 2)).toEqual({ x: 0.6, y: 0.8, width: 0.4, height: 0.2 });
    expect(moveBox(zone, -2, -2)).toEqual({ x: 0, y: 0, width: 0.4, height: 0.2 });
  });

  it("resizes from any corner and keeps the opposite corner fixed", () => {
    const grown = resizeBox(zone, "se", 0.1, 0.1);
    expect(grown.x).toBe(0.2);
    expect(grown.y).toBe(0.3);
    expect(grown.width).toBeCloseTo(0.5);
    expect(grown.height).toBeCloseTo(0.3);

    const pulled = resizeBox(zone, "nw", -0.1, -0.1);
    expect(pulled.x).toBeCloseTo(0.1);
    expect(pulled.y).toBeCloseTo(0.2);
    expect(pulled.x + pulled.width).toBeCloseTo(0.6);
    expect(pulled.y + pulled.height).toBeCloseTo(0.5);

    const left = resizeBox(zone, "sw", 0.05, 0.05);
    expect(left.x).toBeCloseTo(0.25);
    expect(left.y).toBe(0.3);
    expect(left.height).toBeCloseTo(0.25);
  });

  it("never flips a box or lets it leave the photo while resizing", () => {
    const squashed = resizeBox(zone, "se", -1, -1);
    expect(squashed.width).toBeCloseTo(minSide);
    expect(squashed.height).toBeCloseTo(minSide);
    expect(squashed.x).toBe(0.2);
    const stretched = resizeBox(zone, "nw", -1, -1);
    expect(stretched).toEqual({ x: 0, y: 0, width: 0.6000000000000001, height: 0.5 });
  });
});

describe("photo-blur history", () => {
  const added = historyReducer(emptyHistory, { type: "commit", step: () => [zone] });

  it("undoes and redoes added zones", () => {
    const undone = historyReducer(added, { type: "undo" });
    expect(undone.regions).toEqual([]);
    expect(historyReducer(undone, { type: "redo" }).regions).toEqual([zone]);
  });

  it("puts effect and intensity changes in the history", () => {
    const pixelated = historyReducer(added, { type: "commit", step: restyleRegion("a", { mode: "pixelate" }) });
    const stronger = historyReducer(pixelated, { type: "commit", step: restyleRegion("a", { strength: 80 }) });
    expect(stronger.regions[0]).toMatchObject({ mode: "pixelate", strength: 80 });
    const back = historyReducer(stronger, { type: "undo" });
    expect(back.regions[0]).toMatchObject({ mode: "pixelate", strength: 55 });
    expect(historyReducer(back, { type: "undo" }).regions[0]).toMatchObject({ mode: "blur", strength: 55 });
  });

  it("keeps a whole drag as one step", () => {
    let state: HistoryState = added;
    state = historyReducer(state, { type: "commit", step: placeRegion("a", moveBox(zone, 0.01, 0)) });
    for (let i = 2; i < 10; i += 1) state = historyReducer(state, { type: "patch", step: placeRegion("a", moveBox(zone, i / 100, 0)) });
    expect(state.regions[0].x).toBeCloseTo(0.29);
    const undone = historyReducer(state, { type: "undo" });
    expect(undone.regions[0].x).toBe(0.2);
  });

  it("removes a zone as an undoable step and clears redo after a new change", () => {
    const removed = historyReducer(added, { type: "commit", step: removeRegion("a") });
    expect(removed.regions).toEqual([]);
    const undone = historyReducer(removed, { type: "undo" });
    expect(undone.future).toHaveLength(1);
    const edited = historyReducer(undone, { type: "commit", step: restyleRegion("a", { color: "#ffffff" }) });
    expect(edited.future).toHaveLength(0);
  });
});

describe("photo-blur pixels and names", () => {
  it("averages each mosaic block", () => {
    const data = new Uint8ClampedArray([200, 0, 0, 255, 0, 200, 0, 255, 0, 0, 200, 255, 200, 200, 200, 255]);
    pixelateImageData(data, 2, 2, 2);
    for (let i = 0; i < 4; i += 1) expect(Array.from(data.slice(i * 4, i * 4 + 4))).toEqual([100, 100, 100, 255]);
  });

  it("builds the output name with the saved format", () => {
    expect(redactedFileName("documento.HEIC", "jpg", "censurada")).toBe("documento-censurada.jpg");
    expect(redactedFileName("captura.png", "webp", "redacted")).toBe("captura-redacted.webp");
  });
});
