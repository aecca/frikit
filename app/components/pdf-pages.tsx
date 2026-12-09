import { cn } from "cn";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { FileTextIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import type { Size } from "~/lib/geometry";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { isPasswordError, openPdf, renderPage } from "~/lib/pdf";
import { type PdfPages, pageSizes, watchPages } from "~/lib/pdf-pages";
import type { PdfProblem } from "~/lib/pdf-problems";
import { VendorDownloadError } from "~/lib/vendor";

export type { PdfPages };

type PdfPagesState =
  | { status: "loading" }
  | { status: "ready"; data: Uint8Array; pages: PdfPages }
  | { status: "problem"; problem: PdfProblem };

export function usePdfPages(file: File, check?: (data: Uint8Array) => Promise<PdfProblem | undefined>) {
  const [state, setState] = useState<PdfPagesState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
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
      if (!cancelled) setState({ status: "problem", problem });
    }

    async function open() {
      const data = new Uint8Array(await file.arrayBuffer());
      if (cancelled) return;
      const checking = check ? check(data) : Promise.resolve(undefined);
      const document = await openPdf(data);
      opened = document;
      if (cancelled) return release();
      const [problem, sizes] = await Promise.all([checking, pageSizes(document)]);
      if (cancelled) return;
      if (problem || sizes.length === 0) return fail(problem ?? "broken");
      thumbnails = watchPages(document, sizes);
      setState({ status: "ready", data, pages: thumbnails.pages });
    }

    open().catch((error: unknown) =>
      fail(isPasswordError(error) ? "protected" : error instanceof VendorDownloadError && !navigator.onLine ? "offline" : "broken"),
    );
    return () => {
      cancelled = true;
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
