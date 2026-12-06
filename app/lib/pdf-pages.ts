import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Size } from "~/lib/geometry";
import { openPdf, renderPage } from "~/lib/pdf";

export type PdfPages = {
  document: PDFDocumentProxy;
  sizes: Size[];
  aspect: number;
  watch: (element: HTMLElement, index: number, show: (url: string) => void) => () => void;
};

export function pageSizes(document: PDFDocumentProxy) {
  return Promise.all(
    Array.from({ length: document.numPages }, async (_, index) => {
      const { width, height } = (await document.getPage(index + 1)).getViewport({ scale: 1 });
      return { width, height };
    }),
  );
}

function usualAspect(sizes: Size[]) {
  const ratios = sizes.map((size) => size.width / size.height).sort((a, b) => a - b);
  return Math.min(2, Math.max(0.5, ratios[Math.floor((ratios.length - 1) / 2)] ?? 1));
}

export function watchPages(document: PDFDocumentProxy, sizes: Size[]) {
  const aspect = usualAspect(sizes);
  const urls = new Map<number, string>();
  const viewers = new Map<number, Set<(url: string) => void>>();
  const targets = new Map<Element, number>();
  const visible = new Set<Element>();
  const wanted = new Map<number, number>();
  const failed = new Set<number>();
  let running = false;
  let closed = false;

  function want(index: number) {
    if (urls.has(index) || failed.has(index)) return;
    const element = [...visible].find((other) => targets.get(other) === index);
    if (!(element instanceof HTMLElement) || element.offsetWidth === 0) {
      wanted.delete(index);
      return;
    }
    const ratio = sizes[index].width / sizes[index].height;
    wanted.set(index, Math.max(1, Math.round(2 * element.offsetWidth * Math.min(1, ratio / aspect))));
  }

  function publish(index: number, blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.set(index, url);
    viewers.get(index)?.forEach((show) => show(url));
  }

  async function render(index: number, width: number) {
    try {
      const canvas = await renderPage(document, index + 1, { width });
      const blob = closed ? null : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      canvas.width = 0;
      canvas.height = 0;
      if (closed) return;
      if (blob) publish(index, blob);
      else failed.add(index);
    } catch {
      failed.add(index);
    }
  }

  async function drain(): Promise<void> {
    if (closed || wanted.size === 0) {
      running = false;
      return;
    }
    const index = Math.min(...wanted.keys());
    const width = wanted.get(index) ?? 1;
    wanted.delete(index);
    await render(index, width);
    return drain();
  }

  function pump() {
    if (running) return;
    running = true;
    void drain();
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const touched = new Set<number>();
      for (const entry of entries) {
        const index = targets.get(entry.target);
        if (index === undefined) continue;
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
        touched.add(index);
      }
      touched.forEach(want);
      pump();
    },
    { rootMargin: "50% 0px" },
  );

  const pages: PdfPages = {
    document,
    sizes,
    aspect,
    watch(element, index, show) {
      const url = urls.get(index);
      if (url) show(url);
      const own = viewers.get(index) ?? new Set<(url: string) => void>();
      own.add(show);
      viewers.set(index, own);
      targets.set(element, index);
      observer.observe(element);
      return () => {
        observer.unobserve(element);
        targets.delete(element);
        visible.delete(element);
        own.delete(show);
        want(index);
      };
    },
  };

  return {
    pages,
    close() {
      closed = true;
      observer.disconnect();
      wanted.clear();
      viewers.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    },
  };
}

export async function loadPdfPages(data: Uint8Array): Promise<{ pages: PdfPages; close: () => void }> {
  const document = await openPdf(data);
  const sizes = await pageSizes(document);
  if (sizes.length === 0) {
    void document.loadingTask.destroy();
    throw new Error("Empty PDF");
  }
  const thumbnails = watchPages(document, sizes);
  return {
    pages: thumbnails.pages,
    close() {
      thumbnails.close();
      void document.loadingTask.destroy();
    },
  };
}
