import type { CSSProperties, PointerEvent, ReactNode, Ref } from "react";
import type { PdfPages } from "~/components/pdf-pages";
import { usePageImage } from "~/lib/page-image";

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
      className="relative grid min-h-[min(55dvh,26rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none"
      style={{ "--ratio": ratio } as CSSProperties}
    >
      <div
        ref={ref}
        onPointerDown={onPointerDown}
        className="relative rounded-xs bg-white shadow-[0_1px_3px_oklch(0_0_0/12%)] select-none"
        style={{ width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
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
