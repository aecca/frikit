import { cn } from "cn";
import { FileTextIcon } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import type { Size } from "~/lib/geometry";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { isPasswordError, openPdf, renderPage } from "~/lib/pdf";
import type { PdfProblem } from "~/lib/pdf-problems";

export type PdfPages = {
  document: PDFDocumentProxy;
  sizes: Size[];
  aspect: number;
  watch: (element: HTMLElement, index: number, show: (url: string) => void) => () => void;
};

type PdfPagesState =
  | { status: "loading" }
  | { status: "ready"; data: Uint8Array; pages: PdfPages }
  | { status: "problem"; problem: PdfProblem };

function pageSizes(document: PDFDocumentProxy) {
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

function watchPages(document: PDFDocumentProxy, sizes: Size[]) {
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

  async function pump() {
    if (running) return;
    running = true;
    while (!closed && wanted.size > 0) {
      const index = Math.min(...wanted.keys());
      const width = wanted.get(index) ?? 1;
      wanted.delete(index);
      try {
        const canvas = await renderPage(document, index + 1, { width });
        const blob = closed ? null : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
        canvas.width = 0;
        canvas.height = 0;
        if (closed) break;
        if (blob) {
          const url = URL.createObjectURL(blob);
          urls.set(index, url);
          viewers.get(index)?.forEach((show) => show(url));
        } else {
          failed.add(index);
        }
      } catch {
        failed.add(index);
      }
    }
    running = false;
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
      void pump();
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

export function usePdfPages(file: File, check?: (data: Uint8Array) => Promise<PdfProblem | undefined>) {
  const [state, setState] = useState<PdfPagesState>({ status: "loading" });

  useEffect(() => {
    let closed = false;
    let opened: PDFDocumentProxy | undefined;
    let thumbnails: ReturnType<typeof watchPages> | undefined;

    function release() {
      thumbnails?.close();
      void opened?.loadingTask.destroy();
      thumbnails = undefined;
      opened = undefined;
    }

    function fail(problem: PdfProblem) {
      release();
      if (!closed) setState({ status: "problem", problem });
    }

    async function open() {
      const data = new Uint8Array(await file.arrayBuffer());
      if (closed) return;
      const checking = check ? check(data) : Promise.resolve(undefined);
      const document = await openPdf(data);
      opened = document;
      if (closed) return release();
      const [problem, sizes] = await Promise.all([checking, pageSizes(document)]);
      if (closed) return;
      if (problem || sizes.length === 0) return fail(problem ?? "broken");
      thumbnails = watchPages(document, sizes);
      setState({ status: "ready", data, pages: thumbnails.pages });
    }

    open().catch((error: unknown) => fail(isPasswordError(error) ? "protected" : "broken"));
    return () => {
      closed = true;
      release();
    };
  }, [file, check]);

  return state;
}

export function usePagePreview(pages: PdfPages | undefined, index: number, width: number | undefined) {
  const [preview, setPreview] = useState<{ pages: PdfPages; index: number; width: number; blob: Blob } | null>(null);

  useEffect(() => {
    if (!pages || !width) return;
    let cancelled = false;
    renderPage(pages.document, index + 1, { width: width * 2 })
      .then((canvas) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85)))
      .then((blob) => {
        if (!cancelled && blob) setPreview({ pages, index, width, blob });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pages, index, width]);

  const current = preview && preview.pages === pages && preview.index === index && preview.width === width;
  return useObjectUrl(current ? preview.blob : null);
}

export function PdfHeader({
  lang,
  file,
  meta,
  onFiles,
}: {
  lang: Lang;
  file: File;
  meta: ReactNode;
  onFiles: (files: File[]) => void;
}) {
  return (
    <FileList>
      <FileRow icon={<FileTextIcon />} name={file.name} meta={meta}>
        <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );
}

export function PageGrid({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      className={cn("grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5", className)}
      {...props}
    />
  );
}

export function PageCell({
  label,
  actions,
  className,
  children,
  ...props
}: ComponentProps<"li"> & { label: ReactNode; actions?: ReactNode }) {
  return (
    <li className={cn("grid content-start gap-1.5", className)} {...props}>
      {children}
      <div className="flex min-h-7 items-center justify-between gap-1">
        <span className="text-[13px] text-muted-foreground tabular-nums">{label}</span>
        {actions && <div className="flex items-center gap-0.5">{actions}</div>}
      </div>
    </li>
  );
}

export function PageButton({ className, ...props }: Omit<ComponentProps<typeof Button>, "variant" | "size">) {
  return <Button variant="ghost" size="icon-sm" className={cn("text-muted-foreground", className)} {...props} />;
}

function pageBox(size: Size, aspect: number, rotation: number) {
  const ratio = size.width / size.height;
  const wide = ratio >= aspect;
  const turned = rotation % 180 !== 0;
  return {
    width: wide ? 1 : ratio / aspect,
    height: wide ? aspect / ratio : 1,
    scale: turned ? Math.min(1, wide ? Math.min(ratio, 1 / aspect) : Math.min(aspect, 1 / ratio)) : 1,
  };
}

export function PageThumbnail({
  pages,
  index,
  rotation = 0,
  className,
  style,
  ...props
}: { pages: PdfPages; index: number; rotation?: number } & Omit<ComponentProps<"div">, "children" | "ref">) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const unwatch = pages.watch(element, index, setUrl);
    return () => unwatch();
  }, [pages, index]);

  const box = pageBox(pages.sizes[index], pages.aspect, rotation);

  return (
    <div ref={ref} className={cn("relative", className)} style={{ aspectRatio: pages.aspect, ...style }} {...props}>
      <div
        className="absolute overflow-hidden rounded-sm border bg-muted"
        style={{
          width: `${box.width * 100}%`,
          height: `${box.height * 100}%`,
          left: `${(1 - box.width) * 50}%`,
          top: `${(1 - box.height) * 50}%`,
          transform: rotation ? `rotate(${rotation}deg) scale(${box.scale})` : undefined,
        }}
      >
        {url && <img src={url} alt="" draggable={false} className="pointer-events-none size-full" />}
      </div>
    </div>
  );
}
