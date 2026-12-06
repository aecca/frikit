import { degrees, PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { changeTurns, isTurned, rotatePdf, startTurns } from "./logic";

async function pdfWithPages(pages: { width: number; rotation?: number }[]) {
  const document = await PDFDocument.create();
  for (const { width, rotation } of pages) {
    const page = document.addPage([width, 400]);
    if (rotation !== undefined) page.setRotation(degrees(rotation));
  }
  return document.save();
}

async function read(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  return {
    widths: document.getPages().map((page) => page.getWidth()),
    rotations: document.getPages().map((page) => page.getRotation().angle),
  };
}

describe("rotatePdf", () => {
  it("adds each turn to the rotation the page already had", async () => {
    const source = await pdfWithPages([{ width: 100 }, { width: 200, rotation: 90 }, { width: 300, rotation: 270 }]);
    const result = await read(await rotatePdf(source, [90, 90, 180]));
    expect(result.rotations).toEqual([90, 180, 90]);
    expect(result.widths).toEqual([100, 200, 300]);
  });

  it("turns to the left and leaves pages without a turn as they were", async () => {
    const source = await pdfWithPages([{ width: 100 }, { width: 200, rotation: 180 }, { width: 300 }]);
    expect((await read(await rotatePdf(source, [-90, 0, 360]))).rotations).toEqual([270, 180, 0]);
  });

  it("keeps a rotation inherited from the page tree", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 400]);
    document.addPage([200, 400]);
    document.catalog.Pages().set(PDFName.of("Rotate"), PDFNumber.of(90));
    expect((await read(await rotatePdf(await document.save(), [90, 0]))).rotations).toEqual([180, 90]);
  });

  it("treats a rotation that is not a multiple of 90 as none, like PDF readers do", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 400]).node.set(PDFName.of("Rotate"), PDFNumber.of(45));
    expect((await read(await rotatePdf(await document.save(), [90]))).rotations).toEqual([90]);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(rotatePdf(new TextEncoder().encode("hola"), [90])).rejects.toThrow();
  });
});

describe("isTurned", () => {
  it("counts whole turns as no turn", () => {
    expect(isTurned(0)).toBe(false);
    expect(isTurned(360)).toBe(false);
    expect(isTurned(-360)).toBe(false);
    expect(isTurned(90)).toBe(true);
    expect(isTurned(-90)).toBe(true);
    expect(isTurned(450)).toBe(true);
  });
});

describe("changeTurns", () => {
  it("turns one page a quarter clockwise each time and keeps counting past a full turn", () => {
    let state = startTurns(3);
    state = changeTurns(state, { type: "page", page: 1 });
    expect(state.turns).toEqual([0, 90, 0]);
    expect(state.notice).toEqual({ kind: "page", page: 1, rotation: 90 });
    for (let turn = 0; turn < 3; turn += 1) state = changeTurns(state, { type: "page", page: 1 });
    expect(state.turns).toEqual([0, 360, 0]);
    expect(state.turns.some(isTurned)).toBe(false);
    expect(state.notice).toEqual({ kind: "page", page: 1, rotation: 0 });
  });

  it("turns only the chosen pages left or right", () => {
    const state = changeTurns(changeTurns(startTurns(3), { type: "page", page: 0 }), { type: "pages", pages: [0, 2], by: -90 });
    expect(state.turns).toEqual([0, 0, -90]);
    expect(state.notice).toEqual({ kind: "pages", count: 2, by: -90 });
    expect(changeTurns(state, { type: "pages", pages: [0, 1, 2], by: 90 }).turns).toEqual([90, 90, 0]);
  });

  it("ignores pages that do not exist", () => {
    const state = startTurns(2);
    expect(changeTurns(state, { type: "page", page: 2 })).toBe(state);
    expect(changeTurns(state, { type: "pages", pages: [5, -1], by: 90 })).toBe(state);
  });
});
