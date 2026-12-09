import { cn } from "cn";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, RotateCwIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MoveButtons } from "~/components/sortable";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { formatBytes, withExtension } from "~/lib/files";
import { useFitGrid, useJoinedRef } from "~/lib/fit-grid";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { orderBy, sortHandle, useSortable } from "~/lib/sortable";
import { useLinkedObject } from "~/lib/tool-options";
import {
  imagesToPdf,
  type PageSettings,
  pageLayout,
  type PdfImage,
  prepareImage,
  type Rect,
  shownSize,
  type Size,
  turnOrientation,
} from "./logic";

type Texts = Messages["tools"]["images-to-pdf"]["ui"];
type Item = { id: string; file: File; turns: number; preview?: string; image?: PdfImage; problem?: boolean };
type Ready = Item & { image: PdfImage };
type Done = { pages: number; size: number; file: File };
type Layout = { page: Size; image: Rect };
type Sortable = ReturnType<typeof useSortable>;

type CardProps = {
  t: Texts;
  item: Item;
  index: number;
  count: number;
  number?: number;
  aspect: number;
  layout: Layout | null;
  sortable: Sortable;
  onTurn: (item: Item) => void;
  onRemove: (item: Item, index: number) => void;
};

const paper = { width: 595.28, height: 841.89 };

function layoutOf(item: Item, settings: PageSettings): Layout | null {
  if (!item.image || item.problem) return null;
  const orientation = turnOrientation(item.image.orientation, item.turns);
  return pageLayout(shownSize({ width: item.image.width, height: item.image.height, orientation }), settings);
}

function usualAspect(pages: Size[]) {
  const ratios = pages.map((page) => page.width / page.height).sort((a, b) => a - b);
  const middle = ratios[Math.floor((ratios.length - 1) / 2)] ?? paper.width / paper.height;
  return Math.min(2, Math.max(0.5, middle));
}

function imageStyle({ page, image }: Layout, turns: number): CSSProperties {
  const odd = turns % 2 === 1;
  return {
    left: `${((image.x + image.width / 2) / page.width) * 100}%`,
    top: `${(1 - (image.y + image.height / 2) / page.height) * 100}%`,
    width: `${((odd ? image.height : image.width) / page.width) * 100}%`,
    height: `${((odd ? image.width : image.height) / page.height) * 100}%`,
    transform: `translate(-50%, -50%) rotate(${turns * 90}deg)`,
  };
}

function useImages(onChange: () => void) {
  const [items, setItems] = useState<Item[]>([]);
  const previews = usePreviews();
  const alive = useRef(true);
  const removed = useRef(new Set<string>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function change(next: (current: Item[]) => Item[]) {
    setItems(next);
    onChange();
  }

  function update(ids: Set<string>, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (ids.has(item.id) ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, turns: 0, preview: previews.direct(file) }));
    change((current) => [...current, ...added]);
    await mapLimit(added, 1, async (item) => {
      if (!alive.current || removed.current.has(item.id)) return;
      try {
        const image = await prepareImage(item.file);
        if (!alive.current || removed.current.has(item.id)) return;
        const preview = item.preview ?? previews.track(new Blob([image.bytes], { type: `image/${image.kind}` }));
        update(new Set([item.id]), { image, preview });
      } catch {
        update(new Set([item.id]), { problem: true });
      }
    });
  }

  function remove(item: Item) {
    removed.current.add(item.id);
    previews.release(item.preview);
    change((current) => current.filter((other) => other.id !== item.id));
  }

  function turn(item: Item) {
    const turns = (item.turns + 1) % 4;
    change((current) => current.map((other) => (other.id === item.id ? { ...other, turns } : other)));
    return turns;
  }

  return { items, change, add, remove, turn, markUnreadable: (ids: Set<string>) => update(ids, { problem: true }) };
}

const startPage: PageSettings = { size: "a4", orientation: "auto", margin: true };

export default function ImagesToPdf({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["images-to-pdf"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [settings, setSettings] = useLinkedObject("images-to-pdf", startPage, { page: "size", orientation: "orientation", margin: "margin" });
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const { items, change, add, remove, turn, markUnreadable } = useImages(reset);
  const names = new Map(items.map((item) => [item.id, item.file.name]));
  const sortable = useSortable(
    items.map((item) => item.id),
    (ids) => change((current) => orderBy(current, ids)),
    (id, position, total) => setNotice(t.moved(names.get(id) ?? "", position, total)),
  );

  const usable = items.filter((item) => !item.problem);
  const ready = usable.filter((item): item is Ready => item.image !== undefined);
  const pending = usable.length > ready.length;
  const unreadable = items.length - usable.length;
  const layouts = new Map(items.map((item) => [item.id, layoutOf(item, settings)]));
  const aspect = usualAspect([...layouts.values()].flatMap((layout) => (layout ? [layout.page] : [])));
  const fit = useFitGrid({ aspect, max: 420 });
  const listRef = useJoinedRef<HTMLUListElement>(fit.listRef, sortable.listRef);
  const numbers = new Map(usable.map((item, index) => [item.id, index + 1]));
  const name = usable.length === 1 ? withExtension(usable[0].file.name, "pdf") : t.filename;
  const bytes = usable.reduce((total, item) => total + item.file.size, 0);

  function reset() {
    setDone(null);
    setFailed(false);
  }

  function discard(item: Item, index: number) {
    flushSync(() => remove(item));
    sortable.focus(index, "[data-remove]");
  }

  function rotate(item: Item) {
    setNotice(t.turned(item.file.name, turn(item) * 90));
  }

  function configure(patch: Partial<PageSettings>) {
    setSettings((current) => ({ ...current, ...patch }));
    reset();
  }

  async function create() {
    setFailed(false);
    try {
      const images = ready.map((item) => ({ ...item.image, orientation: turnOrientation(item.image.orientation, item.turns) }));
      const result = await imagesToPdf(images, settings);
      const skipped = new Set(result.skipped.map((index) => ready[index].id));
      if (skipped.size > 0) markUnreadable(skipped);
      if (result.pages === 0) return;
      const included = ready.filter((item) => !skipped.has(item.id));
      const fileName = included.length === 1 ? withExtension(included[0].file.name, "pdf") : t.filename;
      const file = new File([pdfBlob(result.bytes)], fileName, { type: "application/pdf" });
      saveBlob(file, fileName);
      setDone({ pages: result.pages, size: result.bytes.length, file });
    } catch {
      setFailed(true);
    }
  }

  function note() {
    if (failed) return <span className="text-destructive">{t.failed}</span>;
    if (done) return t.done(done.pages, formatBytes(done.size, locale));
    if (pending) return t.reading;
    return (
      <>
        {ready.length > 0 && t.pages(ready.length)}
        {unreadable > 0 && <span className="block text-destructive">{t.unreadable(unreadable)}</span>}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={name}>
        <CanvasBar title={name} meta={usable.length > 0 ? `${t.images(usable.length)} · ${formatBytes(bytes, locale)}` : undefined}>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>
        <ul
          ref={listRef}
          aria-label={t.list}
          style={fit.style}
          className="relative grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-5 select-none @5xl/main:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]"
        >
          {items.map((item, index) => (
            <PageCard
              key={item.id}
              t={t}
              item={item}
              index={index}
              count={items.length}
              number={numbers.get(item.id)}
              aspect={aspect}
              layout={layouts.get(item.id) ?? null}
              sortable={sortable}
              onTurn={rotate}
              onRemove={discard}
            />
          ))}
          <li ref={fit.probeRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 h-[calc(var(--stage-h)-2rem)] w-px" />
        </ul>
        <p aria-live="polite" className="sr-only">
          {notice}
        </p>
      </Canvas>
      <Panel aria-label={texts.name}>
        <PageOptions t={t} settings={settings} onChange={configure} />
        <PanelResult>
          <div aria-live="polite" className="min-h-5 text-sm text-pretty text-muted-foreground tabular-nums">
            {note()}
          </div>
          <MainButton size="lg" className="w-full" disabled={pending || ready.length === 0} onClick={create}>
            <DownloadIcon />
            {t.create}
          </MainButton>
          {done && <ContinueWith className="w-full justify-center" files={() => [done.file]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function PageOptions({ t, settings, onChange }: { t: Texts; settings: PageSettings; onChange: (patch: Partial<PageSettings>) => void }) {
  const id = useId();
  return (
    <>
      <PanelGroup label={t.size} labelId={`${id}-size`}>
        <SegmentedControl
          aria-labelledby={`${id}-size`}
          value={settings.size}
          onValueChange={(size) => onChange({ size })}
          options={[
            { value: "a4", label: t.sizes.a4 },
            { value: "letter", label: t.sizes.letter },
            { value: "image", label: t.sizes.image },
          ]}
        />
      </PanelGroup>
      {settings.size !== "image" && (
        <>
          <PanelGroup label={t.orientation} labelId={`${id}-orientation`}>
            <SegmentedControl
              aria-labelledby={`${id}-orientation`}
              value={settings.orientation}
              onValueChange={(orientation) => onChange({ orientation })}
              options={[
                { value: "auto", label: t.orientations.auto },
                { value: "portrait", label: t.orientations.portrait },
                { value: "landscape", label: t.orientations.landscape },
              ]}
            />
          </PanelGroup>
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox checked={settings.margin} onCheckedChange={(checked) => onChange({ margin: checked === true })} />
            {t.margin}
          </Label>
        </>
      )}
    </>
  );
}

function PageCard({ t, item, index, count, number, aspect, layout, sortable, onTurn, onRemove }: CardProps) {
  const name = item.file.name;
  return (
    <li data-sort-id={item.id} title={name} className="grid content-start gap-1.5">
      <div
        onPointerDown={(event) => sortable.grab(event, item.id)}
        onContextMenu={sortable.menu}
        className={cn("relative", sortHandle, sortable.dragging === item.id && "opacity-40")}
        style={{ aspectRatio: aspect }}
      >
        <PagePreview item={item} layout={layout} aspect={aspect} />
      </div>
      <div className="flex min-h-7 items-center justify-between gap-1">
        <span className="text-[13px] text-muted-foreground tabular-nums">{number ?? "—"}</span>
        <div className="flex items-center gap-0.5">
          <MoveButtons name={name} index={index} count={count} labels={t} onMove={(by) => sortable.move(item.id, by)} />
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label={`${t.rotate}: ${name}`}
            disabled={item.problem}
            onClick={() => onTurn(item)}
          >
            <RotateCwIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            data-remove=""
            aria-label={`${t.remove}: ${name}`}
            onClick={() => onRemove(item, index)}
          >
            <XIcon />
          </Button>
        </div>
      </div>
    </li>
  );
}

function PagePreview({ item, layout, aspect }: { item: Item; layout: Layout | null; aspect: number }) {
  const page = layout?.page ?? paper;
  const ratio = page.width / page.height;
  const wide = ratio >= aspect;
  const width = wide ? 100 : (ratio / aspect) * 100;
  const height = wide ? (aspect / ratio) * 100 : 100;
  return (
    <div
      className={cn(
        "absolute overflow-hidden rounded-[3px] bg-white shadow-xs ring-1 ring-foreground/10",
        !layout && "grid place-items-center bg-muted",
        !layout && !item.problem && "animate-pulse",
      )}
      style={{ width: `${width}%`, height: `${height}%`, left: `${(100 - width) / 2}%`, top: `${(100 - height) / 2}%` }}
    >
      {item.problem && <ImageOffIcon aria-hidden className="size-6 stroke-[1.5] text-muted-foreground" />}
      {layout && item.preview && (
        <img
          src={item.preview}
          alt=""
          draggable={false}
          decoding="async"
          className="absolute max-w-none [-webkit-user-drag:none]"
          style={imageStyle(layout, item.turns)}
        />
      )}
    </div>
  );
}
