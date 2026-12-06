import { degrees, PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { changePlan, isOriginal, organizePdf, originalPlan, type PlanState, startPlan } from "./logic";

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

  it("moves a page one place and keeps focus on the same button", () => {
    const moved = changePlan(startPlan(3), { type: "act", page: 0, action: "right" });
    expect(order(moved)).toEqual([1, 0, 2]);
    expect(moved.focus).toEqual({ position: 1, action: "right" });
    expect(moved.notice).toEqual({ kind: "moved", page: 0, position: 1, total: 3 });
  });

  it("ignores moves past either end", () => {
    const state = startPlan(3);
    expect(changePlan(state, { type: "act", page: 0, action: "left" })).toBe(state);
    expect(changePlan(state, { type: "act", page: 2, action: "right" })).toBe(state);
  });

  it("deletes a page, moves focus to the next one and never deletes the last page", () => {
    const deleted = changePlan(startPlan(3), { type: "act", page: 2, action: "delete" });
    expect(order(deleted)).toEqual([0, 1]);
    expect(deleted.focus).toEqual({ position: 1, action: "delete" });
    const single = startPlan(1);
    expect(changePlan(single, { type: "act", page: 0, action: "delete" })).toBe(single);
  });

  it("turns a page a quarter at a time", () => {
    let state = startPlan(2);
    for (let turn = 0; turn < 4; turn += 1) state = changePlan(state, { type: "act", page: 1, action: "rotate" });
    expect(state.plan[1].rotation).toBe(0);
    expect(changePlan(state, { type: "act", page: 1, action: "rotate" }).plan[1].rotation).toBe(90);
  });

  it("follows a drag and announces where the page landed", () => {
    let state = changePlan(startPlan(4), { type: "lift", page: 0 });
    state = changePlan(state, { type: "hover", page: 0, over: 2 });
    state = changePlan(state, { type: "hover", page: 0, over: 3 });
    expect(order(state)).toEqual([1, 2, 3, 0]);
    const dropped = changePlan(state, { type: "drop" });
    expect(dropped.notice).toEqual({ kind: "moved", page: 0, position: 3, total: 4 });
    expect(dropped.lifted).toBeNull();
    const back = changePlan(state, { type: "hover", page: 0, over: 1 });
    expect(order(changePlan(back, { type: "cancel" }))).toEqual([0, 1, 2, 3]);
  });

  it("says nothing when a page is dropped where it started", () => {
    const lifted = changePlan(startPlan(3), { type: "lift", page: 1 });
    const dropped = changePlan(changePlan(lifted, { type: "hover", page: 1, over: 1 }), { type: "drop" });
    expect(dropped.notice).toBeNull();
    expect(order(dropped)).toEqual([0, 1, 2]);
  });

  it("goes back to the original", () => {
    const changed = changePlan(changePlan(startPlan(3), { type: "act", page: 1, action: "delete" }), {
      type: "act",
      page: 0,
      action: "rotate",
    });
    const reset = changePlan(changed, { type: "reset" });
    expect(isOriginal(reset.plan, 3)).toBe(true);
    expect(reset.notice).toEqual({ kind: "restored" });
  });
});

describe("plan", () => {
  it("knows when nothing changed", () => {
    expect(isOriginal(originalPlan(3), 3)).toBe(true);
    expect(isOriginal([{ index: 1, rotation: 0 }, { index: 0, rotation: 0 }], 2)).toBe(false);
    expect(isOriginal([{ index: 0, rotation: 90 }], 1)).toBe(false);
    expect(isOriginal(originalPlan(2), 3)).toBe(false);
  });
});
