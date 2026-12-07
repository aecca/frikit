import { type KeyboardEvent, memo, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import type { PdfPages } from "~/components/pdf-pages";
import { pageList } from "~/lib/page-choice";

type StripProps = {
  pages: PdfPages;
  index: number;
  label: string;
  pageLabel: (page: number) => string;
  note?: (index: number) => ReactNode;
  overlay?: (index: number) => ReactNode;
  onSelect: (index: number) => void;
};

const steps = new Map<string, (index: number, last: number) => number>([
  ["ArrowLeft", (index) => index - 1],
  ["ArrowRight", (index) => index + 1],
  ["Home", () => 0],
  ["End", (_, last) => last],
]);

export function PageStrip({ pages, index, label, pageLabel, note, overlay, onSelect }: StripProps) {
  const list = useRef<HTMLDivElement>(null);
  const order = useMemo(() => pageList(pages.sizes.length), [pages]);
  const last = order.length - 1;

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = steps.get(event.key);
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(last, step(index, last)));
    onSelect(next);
    list.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  }

  return (
    <div
      data-strip=""
      ref={list}
      role="tablist"
      aria-label={label}
      onKeyDown={move}
      className="flex items-start gap-2 overflow-x-auto p-1 pb-1.5 [scrollbar-width:thin]"
    >
      {order.map((page) => (
        <StripPage
          key={page}
          pages={pages}
          page={page}
          selected={page === index}
          label={pageLabel(page + 1)}
          note={note ? note(page) : page + 1}
          overlay={overlay?.(page)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

const StripPage = memo(function StripPage({
  pages,
  page,
  selected,
  label,
  note,
  overlay,
  onSelect,
}: {
  pages: PdfPages;
  page: number;
  selected: boolean;
  label: string;
  note: ReactNode;
  overlay: ReactNode;
  onSelect: (index: number) => void;
}) {
  const [url, setUrl] = useState<string>();
  const watch = useCallback((element: HTMLSpanElement | null) => (element ? pages.watch(element, page, setUrl) : undefined), [pages, page]);
  const { width, height } = pages.sizes[page];
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      aria-label={label}
      tabIndex={selected ? 0 : -1}
      onClick={() => onSelect(page)}
      className="group grid shrink-0 justify-items-center gap-1 rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span
        ref={watch}
        className="relative block h-16 rounded-xs bg-white ring-1 ring-foreground/10 transition-shadow group-aria-selected:ring-2 group-aria-selected:ring-foreground"
        style={{ aspectRatio: width / height }}
      >
        {url && <img src={url} alt="" draggable={false} className="pointer-events-none size-full rounded-xs" />}
        {overlay}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums group-aria-selected:font-medium group-aria-selected:text-foreground">{note}</span>
    </button>
  );
});
