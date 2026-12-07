import type { PointerEvent, ReactNode, Ref } from "react";
import type { PdfPages } from "~/components/pdf-pages";
import { usePageImage } from "~/lib/page-image";
import { fitStage, stage } from "~/lib/stage";

export function PageView({
  pages,
  index,
  label,
  ref,
  onPointerDown,
  children,
}: {
  pages: PdfPages;
  index: number;
  label: string;
  ref?: Ref<HTMLDivElement>;
  onPointerDown?: (event: PointerEvent<HTMLDivElement>) => void;
  children?: ReactNode;
}) {
  const url = usePageImage(pages, index);
  const { width, height } = pages.sizes[index];
  const ratio = width / height;
  return (
    <div
      className={stage}
          >
      <div
        ref={ref}
        onPointerDown={onPointerDown}
        className="relative rounded-xs bg-white shadow-[0_1px_3px_oklch(0_0_0/12%)] select-none"
        style={fitStage(ratio)}
      >
        {url ? (
          <img src={url} alt={label} draggable={false} className="pointer-events-none size-full rounded-xs" />
        ) : (
          <div role="img" aria-label={label} className="size-full animate-pulse rounded-xs bg-muted" />
        )}
        {children}
      </div>
    </div>
  );
}
