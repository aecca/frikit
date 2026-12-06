import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPdfPages, watchPages } from "./pdf-pages";

const pdf = vi.hoisted(() => ({
  rendered: [] as { page: number; width: number }[],
  running: 0,
  most: 0,
  openPdf: vi.fn(),
}));

vi.mock("~/lib/pdf", () => ({
  openPdf: pdf.openPdf,
  renderPage: async (_document: unknown, page: number, size: { width: number }) => {
    pdf.rendered.push({ page, width: size.width });
    pdf.running += 1;
    pdf.most = Math.max(pdf.most, pdf.running);
    await new Promise((resolve) => setTimeout(resolve, 1));
    pdf.running -= 1;
    return {
      width: size.width,
      height: size.width,
      toBlob: (done: (blob: Blob | null) => void) => done(new Blob([String(page)])),
    };
  },
}));

class Tile {
  offsetWidth = 100;
}

class Observer {
  static last: Observer;
  constructor(readonly report: (entries: { target: Tile; isIntersecting: boolean }[]) => void) {
    Observer.last = this;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
  show(targets: Tile[]) {
    this.report(targets.map((target) => ({ target, isIntersecting: true })));
  }
}

const square = { width: 100, height: 100 };
const doc = {} as PDFDocumentProxy;

beforeEach(() => {
  pdf.rendered = [];
  pdf.running = 0;
  pdf.most = 0;
  vi.stubGlobal("HTMLElement", Tile);
  vi.stubGlobal("IntersectionObserver", Observer);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("watchPages", () => {
  it("renders the visible pages one at a time, lowest page first, and shows each url", async () => {
    const { pages, close } = watchPages(doc, [square, square, square]);
    const elements = [new Tile(), new Tile(), new Tile()];
    const shown = new Map<number, string>();
    for (const index of [2, 0, 1]) {
      pages.watch(elements[index] as unknown as HTMLElement, index, (url) => shown.set(index, url));
    }
    Observer.last.show([elements[2], elements[0], elements[1]]);
    await vi.waitFor(() => expect(shown.size).toBe(3));
    expect(pdf.rendered).toEqual([
      { page: 1, width: 200 },
      { page: 2, width: 200 },
      { page: 3, width: 200 },
    ]);
    expect(pdf.most).toBe(1);
    close();
  });

  it("stops rendering and revokes its urls once closed", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const { pages, close } = watchPages(doc, [square, square, square]);
    const elements = [new Tile(), new Tile(), new Tile()];
    const shown: string[] = [];
    pages.watch(elements[0] as unknown as HTMLElement, 0, (url) => {
      shown.push(url);
      close();
    });
    pages.watch(elements[1] as unknown as HTMLElement, 1, (url) => shown.push(url));
    pages.watch(elements[2] as unknown as HTMLElement, 2, (url) => shown.push(url));
    Observer.last.show(elements);
    await vi.waitFor(() => expect(shown).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(pdf.rendered.map((call) => call.page)).toEqual([1]);
    expect(revoke).toHaveBeenCalledWith(shown[0]);
  });
});

describe("loadPdfPages", () => {
  it("rejects a PDF without pages and closes it", async () => {
    const destroy = vi.fn(async () => undefined);
    pdf.openPdf.mockResolvedValueOnce({ numPages: 0, loadingTask: { destroy } });
    await expect(loadPdfPages(new Uint8Array())).rejects.toThrow("Empty PDF");
    expect(destroy).toHaveBeenCalledOnce();
  });
});
