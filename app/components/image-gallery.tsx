import { cn } from "cn";
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, LoaderCircleIcon, XIcon, ZoomInIcon, ZoomOutIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";

export type GalleryItem = {
  id: string;
  title: string;
  src?: string;
  thumbnail?: string;
  meta?: string;
  loading?: boolean;
  onDownload?: () => void | Promise<void>;
};

function outsideDialog(event: PointerEvent, dialog: HTMLDialogElement) {
  const rect = dialog.getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
}

function GalleryHeader({
  item,
  titleId,
  position,
  count,
  zoomable,
  zoomed,
  onZoom,
  onClose,
}: {
  item: GalleryItem;
  titleId: string;
  position: number;
  count: number;
  zoomable: boolean;
  zoomed: boolean;
  onZoom: () => void;
  onClose: () => void;
}) {
  const t = useMessages().components.gallery;
  return (
    <header className="flex shrink-0 items-center gap-3 border-b px-4 py-2.5 sm:px-5">
      <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
        {count > 1 && (
          <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
            {position} / {count}
          </span>
        )}
        <h2 id={titleId} className="truncate text-sm font-semibold sm:text-[15px]">
          {item.title}
        </h2>
        {item.meta && (
          <span className="truncate text-xs text-muted-foreground tabular-nums max-sm:hidden">{item.meta}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {zoomable && (
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={zoomed}
            aria-label={zoomed ? t.zoomOut : t.zoomIn}
            title={zoomed ? t.zoomOut : t.zoomIn}
            onClick={onZoom}
            className="gap-1.5"
          >
            {zoomed ? <ZoomOutIcon /> : <ZoomInIcon />}
            <span className="max-sm:hidden">{zoomed ? t.zoomOut : t.zoomIn}</span>
          </Button>
        )}
        {item.onDownload && (
          <Button variant="outline" size="sm" onClick={() => void item.onDownload?.()} className="gap-1.5">
            <DownloadIcon />
            <span className="max-sm:hidden">{t.download}</span>
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" aria-label={t.close} title={t.close} autoFocus onClick={onClose}>
          <XIcon />
        </Button>
      </div>
    </header>
  );
}

function GalleryImage({
  item,
  src,
  zoomed,
  onZoom,
}: {
  item: GalleryItem;
  src: string;
  zoomed: boolean;
  onZoom: () => void;
}) {
  const t = useMessages().components.gallery;
  return (
    <button
      type="button"
      aria-label={zoomed ? t.zoomOut : t.zoomIn}
      onClick={onZoom}
      className={cn(
        "relative m-auto block rounded-sm border bg-card shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
        zoomed ? "cursor-zoom-out" : "flex max-h-full max-w-full cursor-zoom-in items-center justify-center",
      )}
    >
      <img
        src={src}
        alt={item.title}
        className={cn(
          "block select-none",
          zoomed ? "h-auto max-w-none" : "max-h-[calc(min(92dvh,60rem)-10.5rem)] max-w-full object-contain",
          item.loading && !item.src && "opacity-75",
        )}
      />
    </button>
  );
}

function GalleryStage({
  item,
  src,
  zoomed,
  multiple,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onZoom,
  onTouchStart,
  onTouchEnd,
}: {
  item: GalleryItem;
  src: string | undefined;
  zoomed: boolean;
  multiple: boolean;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onZoom: () => void;
  onTouchStart: (event: React.TouchEvent<HTMLDivElement>) => void;
  onTouchEnd: (event: React.TouchEvent<HTMLDivElement>) => void;
}) {
  const t = useMessages().components.gallery;
  return (
    <div className="relative flex min-h-0 flex-1 bg-muted/60" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {multiple && (
        <Button
          variant="outline"
          size="icon"
          aria-label={t.previous}
          title={t.previous}
          disabled={!canPrev}
          onClick={onPrev}
          className="absolute top-1/2 left-3 z-10 -translate-y-1/2 rounded-full bg-background/90 shadow-sm backdrop-blur-xs"
        >
          <ChevronLeftIcon />
        </Button>
      )}

      <div
        className={cn(
          "flex size-full min-h-0 flex-1 p-4 sm:p-6",
          zoomed ? "items-start justify-start overflow-auto" : "items-center justify-center overflow-hidden",
        )}
      >
        {src ? (
          <GalleryImage item={item} src={src} zoomed={zoomed} onZoom={onZoom} />
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircleIcon className="size-4 animate-spin" />
            <span>{t.loading}</span>
          </div>
        )}
      </div>

      {item.loading && src && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute right-4 bottom-3 flex items-center gap-1.5 rounded-full border bg-background/90 px-2.5 py-1 text-xs text-muted-foreground shadow-xs backdrop-blur-xs"
        >
          <LoaderCircleIcon className="size-3.5 animate-spin" />
          <span>{t.loading}</span>
        </div>
      )}

      {multiple && (
        <Button
          variant="outline"
          size="icon"
          aria-label={t.next}
          title={t.next}
          disabled={!canNext}
          onClick={onNext}
          className="absolute top-1/2 right-3 z-10 -translate-y-1/2 rounded-full bg-background/90 shadow-sm backdrop-blur-xs"
        >
          <ChevronRightIcon />
        </Button>
      )}
    </div>
  );
}

function GalleryStrip({
  items,
  activeIndex,
  activeRef,
  renderThumb,
  onSelect,
}: {
  items: GalleryItem[];
  activeIndex: number;
  activeRef: RefObject<HTMLButtonElement | null>;
  renderThumb?: (item: GalleryItem, itemIndex: number) => ReactNode;
  onSelect: (index: number) => void;
}) {
  const t = useMessages().components.gallery;
  return (
    <div
      role="region"
      aria-label={t.counter(activeIndex + 1, items.length)}
      className="flex shrink-0 items-center gap-2 overflow-x-auto border-t bg-side/60 px-4 py-2.5 [scrollbar-width:thin]"
    >
      {items.map((item, itemIndex) => {
        const active = itemIndex === activeIndex;
        return (
          <button
            key={item.id}
            ref={active ? activeRef : undefined}
            type="button"
            aria-label={item.title}
            aria-current={active ? "true" : undefined}
            onClick={() => onSelect(itemIndex)}
            className={cn(
              "group relative flex shrink-0 flex-col items-center gap-1 rounded-lg p-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active ? "bg-card ring-2 ring-foreground" : "opacity-70 hover:bg-card/70 hover:opacity-100",
            )}
          >
            <div className="grid h-12 w-10 place-items-center overflow-hidden rounded-xs bg-muted">
              {renderThumb ? (
                renderThumb(item, itemIndex)
              ) : item.thumbnail || item.src ? (
                <img src={item.thumbnail ?? item.src} alt="" className="size-full object-cover" />
              ) : null}
            </div>
            <span className="text-[11px] leading-none text-muted-foreground tabular-nums">{itemIndex + 1}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ImageGallery({
  items,
  index,
  onIndexChange,
  renderThumb,
}: {
  items: GalleryItem[];
  index: number | null;
  onIndexChange: (next: number | null) => void;
  renderThumb?: (item: GalleryItem, itemIndex: number) => ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeThumbRef = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const open = index !== null && index >= 0 && index < items.length;
  const activeIndex = open ? index : 0;
  const current = open ? items[activeIndex] : undefined;
  const multiple = items.length > 1;
  const canPrev = open && activeIndex > 0;
  const canNext = open && activeIndex < items.length - 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    activeThumbRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [open, activeIndex]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const onDown = (event: PointerEvent) => {
      pressedOutside = outsideDialog(event, dialog);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && outsideDialog(event, dialog)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  function go(next: number) {
    if (next < 0 || next >= items.length) return;
    setZoomed(false);
    onIndexChange(next);
  }

  function close() {
    setZoomed(false);
    onIndexChange(null);
  }

  function toggleZoom() {
    setZoomed((value) => !value);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (!multiple) return;
    if (event.key === "ArrowLeft" && canPrev) {
      event.preventDefault();
      go(activeIndex - 1);
    } else if (event.key === "ArrowRight" && canNext) {
      event.preventDefault();
      go(activeIndex + 1);
    } else if (event.key === "Home" && activeIndex !== 0) {
      event.preventDefault();
      go(0);
    } else if (event.key === "End" && activeIndex !== items.length - 1) {
      event.preventDefault();
      go(items.length - 1);
    }
  }

  function startSwipe(event: React.TouchEvent<HTMLDivElement>) {
    if (zoomed || !multiple || event.touches.length !== 1) return;
    const touch = event.touches[0];
    swipeStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function endSwipe(event: React.TouchEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || zoomed || !multiple) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && canNext) go(activeIndex + 1);
      else if (dx > 0 && canPrev) go(activeIndex - 1);
    }
  }

  const shownSrc = current?.src ?? current?.thumbnail;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={close}
      onKeyDown={handleKeyDown}
      className="m-auto h-[min(92dvh,60rem)] w-[min(96vw,78rem)] max-h-none max-w-none overflow-hidden rounded-2xl border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-[2px] open:flex open:flex-col"
    >
      {current && (
        <>
          <GalleryHeader
            item={current}
            titleId={titleId}
            position={activeIndex + 1}
            count={items.length}
            zoomable={Boolean(shownSrc)}
            zoomed={zoomed}
            onZoom={toggleZoom}
            onClose={() => dialogRef.current?.close()}
          />

          <GalleryStage
            item={current}
            src={shownSrc}
            zoomed={zoomed}
            multiple={multiple}
            canPrev={canPrev}
            canNext={canNext}
            onPrev={() => go(activeIndex - 1)}
            onNext={() => go(activeIndex + 1)}
            onZoom={toggleZoom}
            onTouchStart={startSwipe}
            onTouchEnd={endSwipe}
          />

          {current.meta && (
            <p className="border-t px-4 py-1.5 text-center text-xs text-muted-foreground tabular-nums sm:hidden">{current.meta}</p>
          )}

          {multiple && (
            <GalleryStrip
              items={items}
              activeIndex={activeIndex}
              activeRef={activeThumbRef}
              renderThumb={renderThumb}
              onSelect={go}
            />
          )}
        </>
      )}
    </dialog>
  );
}
