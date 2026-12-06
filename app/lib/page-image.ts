import { useEffect, useState } from "react";
import type { PdfPages } from "~/components/pdf-pages";
import { renderPage } from "~/lib/pdf";
import { useObjectUrl } from "~/lib/object-url";

const longestSide = 2000;
const settle = 60;

type Rendered = { pages: PdfPages; index: number; blob: Blob };

async function pageBlob(pages: PdfPages, index: number) {
  const { width, height } = pages.sizes[index];
  const canvas = await renderPage(pages.document, index + 1, { width: Math.round(longestSide * Math.min(1, width / height)) });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

export function usePageImage(pages: PdfPages, index: number) {
  const [rendered, setRendered] = useState<Rendered | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      pageBlob(pages, index)
        .then((blob) => {
          if (!cancelled && blob) setRendered({ pages, index, blob });
        })
        .catch(() => undefined);
    }, settle);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pages, index]);

  const url = useObjectUrl(rendered?.blob ?? null);
  return rendered && rendered.pages === pages && rendered.index === index ? url : null;
}
