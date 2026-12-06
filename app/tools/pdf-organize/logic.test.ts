import { degrees, PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { changePlan, gatherPages, isOriginal, organizePdf, originalPlan, type PlanChange, type PlanState, shiftPages, startPlan } from "./logic";

async function pdfWithPages(pages: { width: number; rotation?: number }[]) {
  const document = await PDFDocument.create();
  for (const { width, rotation } of pages) {
    const page = document.addPage([width, 400]);
    if (rotation !== undefined) page.setRotation(degrees(rotation));
  }
  return document.save();
}

async function pdfWithLink() {
  const document = await PDFDocument.create();
  const pages = [100, 200, 300].map((width) => document.addPage([width, 400]));
  const link = document.context.register(
    document.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 50, 50], Dest: [pages[2].ref, "Fit"], P: pages[0].ref }),
  );
  pages[0].node.set(PDFName.of("Annots"), document.context.obj([link]));
  return document.save();
}

async function read(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  const pageObjects = document.context
    .enumerateIndirectObjects()
    .filter(([, object]) => object instanceof PDFDict && object.get(PDFName.of("Type")) === PDFName.of("Page"));
  return {
    document,
    widths: document.getPages().map((page) => page.getWidth()),
    rotations: document.getPages().map((page) => page.getRotation().angle),
    pageObjects: pageObjects.length,
  };
}

function linkOf(document: PDFDocument, page: number) {
  const annotation = document.getPage(page).node.Annots()?.lookup(0, PDFDict);
  return { dest: annotation?.lookup(PDFName.of("Dest"), PDFArray), parent: annotation?.get(PDFName.of("P")) };
}

describe("organizePdf", () => {
  it("puts the pages in the new order and leaves out the deleted ones", async () => {
    const source = await pdfWithPages([{ width: 100 }, { width: 200 }, { width: 300 }, { width: 400 }]);
    const result = await read(
      await organizePdf(source, [
        { index: 3, rotation: 0 },
        { index: 0, rotation: 0 },
        { index: 2, rotation: 0 },
      ]),
    );
    expect(result.widths).toEqual([400, 100, 300]);
    expect(result.pageObjects).toBe(3);
  });

  it("adds each turn to the rotation the page already had", async () => {
    const source = await pdfWithPages([{ width: 100 }, { width: 200, rotation: 90 }, { width: 300, rotation: 270 }]);
    const result = await read(
      await organizePdf(source, [
        { index: 0, rotation: 90 },
        { index: 1, rotation: 90 },
        { index: 2, rotation: 180 },
      ]),
    );
    expect(result.rotations).toEqual([90, 180, 90]);
  });

  it("keeps a rotation inherited from the page tree", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 400]);
    document.catalog.Pages().set(PDFName.of("Rotate"), PDFNumber.of(90));
    const result = await read(await organizePdf(await document.save(), [{ index: 0, rotation: 90 }]));
    expect(result.rotations).toEqual([180]);
  });

  it("treats a rotation that is not a multiple of 90 as none, like PDF readers do", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 400]).node.set(PDFName.of("Rotate"), PDFNumber.of(45));
    const result = await read(await organizePdf(await document.save(), [{ index: 0, rotation: 90 }]));
    expect(result.rotations).toEqual([90]);
  });

  it("points internal links at the moved page without copying it twice", async () => {
    const result = await read(
      await organizePdf(await pdfWithLink(), [
        { index: 2, rotation: 0 },
        { index: 0, rotation: 0 },
      ]),
    );
    const link = linkOf(result.document, 1);
    expect(result.widths).toEqual([300, 100]);
    expect(result.pageObjects).toBe(2);
    expect(link.dest?.get(0)).toBe(result.document.getPage(0).ref);
    expect(link.parent).toBe(result.document.getPage(1).ref);
  });

  it("does not carry a deleted page along through a link to it", async () => {
    const result = await read(
      await organizePdf(await pdfWithLink(), [
        { index: 0, rotation: 0 },
        { index: 1, rotation: 0 },
      ]),
    );
    expect(result.widths).toEqual([100, 200]);
    expect(result.pageObjects).toBe(2);
    expect(linkOf(result.document, 0).dest?.get(0)).toBe(PDFNull);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(organizePdf(new TextEncoder().encode("hola"), [])).rejects.toThrow();
  });
});

describe("changePlan", () => {
  const order = (state: PlanState) => state.plan.map((item) => item.index);
  const run = (state: PlanState, ...changes: PlanChange[]) => changes.reduce(changePlan, state);

  it("toggles pages and adds the range in view order with Shift", () => {
    let state = run(startPlan(6), { type: "shift", by: 1, page: 0 }, { type: "select", page: 1, range: false });
    expect(order(state)).toEqual([1, 0, 2, 3, 4, 5]);
    state = run(state, { type: "select", page: 3, range: true });
    expect([...state.selected].sort()).toEqual([0, 1, 2, 3]);
    state = run(state, { type: "select", page: 0, range: false });
    expect([...state.selected].sort()).toEqual([1, 2, 3]);
    expect(run(state, { type: "choose", pages: [4, 5, 9] }).selected).toEqual(new Set([4, 5]));
  });

  it("moves a focused page one place, or every selected page together, and keeps focus on the page", () => {
    const moved = changePlan(startPlan(3), { type: "shift", by: 1, page: 0 });
    expect(order(moved)).toEqual([1, 0, 2]);
    expect(moved.focus).toEqual({ page: 0 });
    expect(moved.notice).toEqual({ kind: "moved", pages: [0], position: 1, total: 3 });
    const group = run(startPlan(5), { type: "choose", pages: [1, 3] }, { type: "shift", by: -1 });
    expect(order(group)).toEqual([1, 0, 3, 2, 4]);
    expect(group.focus).toBeNull();
    expect(order(changePlan(group, { type: "shift", by: -1 }))).toEqual([1, 3, 0, 2, 4]);
  });

  it("ignores moves past either end", () => {
    const state = startPlan(3);
    expect(changePlan(state, { type: "shift", by: -1, page: 0 })).toBe(state);
    expect(changePlan(state, { type: "shift", by: 1, page: 2 })).toBe(state);
    expect(changePlan(state, { type: "shift", by: 1 })).toBe(state);
  });

  it("deletes the selected pages, moves focus to the next page and never deletes every page", () => {
    const deleted = run(startPlan(4), { type: "choose", pages: [1, 2] }, { type: "remove", page: 1 });
    expect(order(deleted)).toEqual([0, 3]);
    expect(deleted.selected.size).toBe(0);
    expect(deleted.focus).toEqual({ page: 3 });
    expect(deleted.notice).toEqual({ kind: "removed", pages: [1, 2] });
    expect(changePlan(startPlan(3), { type: "remove", page: 2 }).focus).toEqual({ page: 1 });
    const all = run(startPlan(2), { type: "choose", pages: [0, 1] });
    expect(changePlan(all, { type: "remove" })).toBe(all);
    expect(changePlan(startPlan(2), { type: "remove" })).toEqual(startPlan(2));
  });

  it("turns the selected pages either way, or only the focused page when it is not selected", () => {
    let state = run(startPlan(3), { type: "choose", pages: [0, 2] }, { type: "turn", by: 90 });
    expect(state.plan.map((item) => item.rotation)).toEqual([90, 0, 90]);
    expect(state.notice).toEqual({ kind: "turned", pages: [0, 2], rotation: 90 });
    state = run(state, { type: "turn", by: -90, page: 1 });
    expect(state.plan.map((item) => item.rotation)).toEqual([90, -90, 90]);
    state = run(state, { type: "turn", by: -90 }, { type: "turn", by: 90, page: 1 });
    expect(isOriginal(state.plan, 3)).toBe(true);
  });

  it("follows a drag and announces where the page landed", () => {
    let state = run(startPlan(4), { type: "lift", page: 0 }, { type: "hover", over: 2 }, { type: "hover", over: 3 });
    expect(order(state)).toEqual([1, 2, 3, 0]);
    const dropped = changePlan(state, { type: "drop" });
    expect(dropped.notice).toEqual({ kind: "moved", pages: [0], position: 3, total: 4 });
    expect(dropped.lifted).toBeNull();
    expect(order(changePlan(dropped, { type: "undo" }))).toEqual([0, 1, 2, 3]);
    const back = changePlan(state, { type: "hover", over: 1 });
    expect(order(back)).toEqual([0, 1, 2, 3]);
    expect(order(changePlan(state, { type: "cancel" }))).toEqual([0, 1, 2, 3]);
  });

  it("drags every selected page together when one of them is dragged", () => {
    let state = run(startPlan(5), { type: "choose", pages: [0, 3] }, { type: "lift", page: 3 }, { type: "hover", over: 1 });
    expect(order(state)).toEqual([1, 0, 3, 2, 4]);
    state = run(state, { type: "hover", over: 4 }, { type: "drop" });
    expect(order(state)).toEqual([1, 2, 4, 0, 3]);
    expect(state.notice).toEqual({ kind: "moved", pages: [0, 3], position: 3, total: 5 });
  });

  it("says nothing when a page is dropped where it started", () => {
    const dropped = run(startPlan(3), { type: "lift", page: 1 }, { type: "hover", over: 1 }, { type: "drop" });
    expect(dropped.notice).toBeNull();
    expect(dropped.past).toEqual([]);
    expect(order(dropped)).toEqual([0, 1, 2]);
  });

  it("undoes and redoes each change", () => {
    const changed = run(startPlan(3), { type: "remove", page: 1 }, { type: "turn", by: 90, page: 0 });
    const undone = changePlan(changed, { type: "undo" });
    expect(order(undone)).toEqual([0, 2]);
    expect(undone.plan[0].rotation).toBe(0);
    expect(undone.notice).toEqual({ kind: "undone" });
    const twice = changePlan(undone, { type: "undo" });
    expect(order(twice)).toEqual([0, 1, 2]);
    expect(changePlan(twice, { type: "undo" })).toBe(twice);
    const redone = changePlan(twice, { type: "redo" });
    expect(order(redone)).toEqual([0, 2]);
    expect(changePlan(redone, { type: "remove", page: 0 }).future).toEqual([]);
  });

  it("goes back to the original, and that can be undone too", () => {
    const changed = run(startPlan(3), { type: "remove", page: 1 }, { type: "turn", by: 90, page: 0 });
    const reset = changePlan(changed, { type: "reset" });
    expect(isOriginal(reset.plan, 3)).toBe(true);
    expect(reset.notice).toEqual({ kind: "restored" });
    expect(changePlan(reset, { type: "undo" }).plan).toEqual(changed.plan);
    expect(changePlan(startPlan(2), { type: "reset" })).toEqual(startPlan(2));
  });
});

describe("plan", () => {
  it("knows when nothing changed", () => {
    expect(isOriginal(originalPlan(3), 3)).toBe(true);
    expect(isOriginal([{ index: 1, rotation: 0 }, { index: 0, rotation: 0 }], 2)).toBe(false);
    expect(isOriginal([{ index: 0, rotation: 90 }], 1)).toBe(false);
    expect(isOriginal([{ index: 0, rotation: 360 }], 1)).toBe(true);
    expect(isOriginal(originalPlan(2), 3)).toBe(false);
  });

  it("moves a selection one place without breaking blocks at the ends", () => {
    const plan = originalPlan(4);
    expect(shiftPages(plan, new Set([0, 1, 3]), -1)?.map((item) => item.index)).toEqual([0, 1, 3, 2]);
    expect(shiftPages(plan, new Set([0, 1]), -1)).toBeNull();
    expect(shiftPages(plan, new Set([2]), 1)?.map((item) => item.index)).toEqual([0, 1, 3, 2]);
  });

  it("gathers dragged pages next to the page under the pointer", () => {
    const plan = originalPlan(5);
    expect(gatherPages(plan, [0], 2)?.map((item) => item.index)).toEqual([1, 2, 0, 3, 4]);
    expect(gatherPages(plan, [4], 1)?.map((item) => item.index)).toEqual([0, 4, 1, 2, 3]);
    expect(gatherPages(plan, [1, 3], 3)).toBeNull();
  });
});
