import { useEffect, useMemo, useRef } from "react";
import { openPdf, renderPage } from "~/lib/pdf";

const side = 128;

type Cover = { url?: string; pages: number };

function squareOf(page: HTMLCanvasElement) {
  const square = document.createElement("canvas");
  square.width = side;
  square.height = side;
  try {
    const context = square.getContext("2d");
    if (!context) return undefined;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, side, side);
    context.drawImage(page, 0, Math.max(0, (side - page.height) / 2));
    return square.toDataURL("image/jpeg", 0.85);
  } finally {
    square.width = 0;
    square.height = 0;
  }
}

async function drawCover(file: File): Promise<Cover> {
  const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const page = await renderPage(pdf, 1, { width: side });
    try {
      return { url: squareOf(page), pages: pdf.numPages };
    } finally {
      page.width = 0;
      page.height = 0;
    }
  } finally {
    void pdf.loadingTask.destroy();
  }
}

export function useCovers() {
  const queue = useRef<Promise<void>>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return useMemo(
    () => ({
      draw(file: File, show: (cover: Cover) => void) {
        queue.current = (queue.current ?? Promise.resolve())
          .then(async () => {
            const cover = alive.current ? await drawCover(file).catch(() => null) : null;
            if (cover && alive.current) show(cover);
          })
          .catch(() => undefined);
      },
    }),
    [],
  );
}
