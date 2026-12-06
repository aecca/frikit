import { cn } from "cn";
import { DownloadIcon, XIcon } from "lucide-react";
import { type CSSProperties, useEffect, useEffectEvent, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { decodePreview, thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { zipFiles } from "~/lib/files";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Background, outputName } from "./logic";
import { downloadSize, flatten, openRemover } from "./remover";
import type { Cutout } from "./worker";

type Status = "waiting" | "working" | "done" | "unreadable" | "failed";
type Item = { id: string; file: File; preview?: string; status: Status; cutout?: Cutout & { url: string } };
type Done = Item & { cutout: Cutout & { url: string } };

const backgrounds: Background[] = ["transparent", "white", "color"];

const checker: CSSProperties = {
  backgroundColor: "var(--card)",
  backgroundImage: "conic-gradient(var(--border) 25%, transparent 0 50%, var(--border) 0 75%, transparent 0)",
  backgroundSize: "16px 16px",
};

function fill(background: Background, color: string) {
  return background === "white" ? "#ffffff" : color;
}

function backdrop(background: Background, color: string): CSSProperties {
  return background === "transparent" ? checker : { backgroundColor: fill(background, color) };
}

function RowImage({
  item,
  surface,
  selection,
}: {
  item: Item;
  surface: CSSProperties;
  selection?: { active: boolean; onSelect: () => void };
}) {
  const t = useMessages().tools["remove-background"].ui;
  if (item.status === "unreadable") return thumbnail(undefined, true).icon;
  const shown = item.cutout?.url ?? item.preview;
  const image = shown ? (
    <img
      src={shown}
      alt=""
      className={cn("size-11 rounded-md object-cover", !item.cutout && "bg-muted", item.status === "working" && "opacity-50")}
      style={item.cutout ? surface : undefined}
    />
  ) : (
    thumbnail(undefined).icon
  );
  if (!selection) return image;
  return (
    <button
      type="button"
      aria-label={`${t.show}: ${item.file.name}`}
      aria-pressed={selection.active}
      onClick={selection.onSelect}
      className={cn(
        "relative block cursor-pointer rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
        "after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:border-2 after:border-foreground after:shadow-[inset_0_0_0_2px_var(--background)] after:transition-opacity",
        selection.active ? "after:opacity-100" : "after:opacity-0",
      )}
    >
      {image}
    </button>
  );
}

export default function RemoveBackground({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["remove-background"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [background, setBackground] = useState<Background>("transparent");
  const [color, setColor] = useState("#d5e3f3");
  const [selected, setSelected] = useState<string>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [results, setResults] = useState<{ key: string; files: File[] } | null>(null);
  const previews = usePreviews();
  const hasItems = items.length > 0;
  const remover = useModel({ open: openRemover, size: downloadSize, needed: hasItems });
  const { model } = remover;
  const working = items.some((item) => item.status === "working");
  const next = model.state === "ready" && !working ? items.find((item) => item.status === "waiting")?.id : undefined;

  const cut = useEffectEvent(async (itemId: string) => {
    const engine = remover.engine.current;
    const item = items.find((other) => other.id === itemId);
    if (!engine || !item) return;
    update(item.id, { status: "working" });
    const result = await engine.cut(item.file);
    if ("cutout" in result) {
      update(item.id, { status: "done", cutout: { ...result.cutout, url: previews.track(result.cutout.blob) } });
    } else update(item.id, { status: result.problem });
  });

  useEffect(() => {
    if (next) void cut(next);
  }, [next]);

  function revoke(item: Item) {
    previews.release(item.preview);
    previews.release(item.cutout?.url);
  }

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      preview: previews.direct(file),
      status: "waiting" as const,
    }));
    setItems((current) => [...current, ...added]);
    for (const item of added) {
      if (item.preview) continue;
      decodePreview(item.file).then(
        (blob) => update(item.id, { preview: previews.track(blob) }),
        () => undefined,
      );
    }
  }

  function remove(item: Item) {
    revoke(item);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  function cancel() {
    items.forEach(revoke);
    setItems([]);
    setSelected(undefined);
    remover.stop();
  }

  function exported(item: Done) {
    return background === "transparent" ? Promise.resolve(item.cutout.blob) : flatten(item.cutout.blob, fill(background, color));
  }

  async function save(list: Done[]) {
    setSaveFailed(false);
    try {
      if (list.length === 1) {
        saveBlob(await exported(list[0]), outputName(list[0].file.name, background, texts.suffix));
        return;
      }
      const entries = [];
      for (const item of list) {
        const blob = await exported(item);
        entries.push({ name: outputName(item.file.name, background, texts.suffix), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      saveBlob(zipFiles(entries), t.zipName);
    } catch {
      setSaveFailed(true);
    }
  }

  const done = items.filter((item): item is Done => item.status === "done" && item.cutout !== undefined);
  const busy = items.some((item) => item.status === "waiting" || item.status === "working");
  const resultsKey = busy ? "" : [background, background === "color" ? color : "", ...done.map((item) => item.id)].join(" ");
  const resultFiles = results?.key === resultsKey ? results.files : null;

  const exportAll = useEffectEvent(async (signal: AbortSignal) => {
    if (done.length === 0) return;
    try {
      const files = await Promise.all(
        done.map(async (item) => {
          const blob = await exported(item);
          return new File([blob], outputName(item.file.name, background, texts.suffix), { type: blob.type });
        }),
      );
      if (!signal.aborted) setResults({ key: resultsKey, files });
    } catch {
      if (!signal.aborted) setResults(null);
    }
  });

  useEffect(() => {
    if (!resultsKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => exportAll(controller.signal), 200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [resultsKey]);

  if (!hasItems) {
    return (
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
        <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} />
      </div>
    );
  }

  const readable = items.filter((item) => item.status !== "unreadable");
  const current = readable.find((item) => item.id === selected) ?? readable[0];
  const several = items.length > 1;
  const surface = backdrop(background, color);

  function meta(item: Item) {
    if (item.status === "unreadable") return <span className="text-destructive">{t.unreadable}</span>;
    if (item.status === "failed") return <span className="text-destructive">{t.failed}</span>;
    if (item.status === "waiting") return t.waiting;
    if (item.status === "working" || !item.cutout) return t.working;
    const { width, height, reduced } = item.cutout;
    const dimensions = `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
    return reduced ? `${dimensions} · ${t.reduced}` : dimensions;
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-background`} className="text-sm font-medium">
            {t.background}
          </span>
          <div className="flex items-center gap-3">
            <SegmentedControl
              aria-labelledby={`${id}-background`}
              value={background}
              onValueChange={(next) => {
                setBackground(next);
                setSaveFailed(false);
              }}
              options={backgrounds.map((value) => ({ value, label: t.backgrounds[value] }))}
            />
            {background === "color" && (
              <input
                type="color"
                aria-label={t.pickColor}
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-9.5 w-12 cursor-pointer rounded-lg border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 [&::-moz-color-swatch]:rounded-[5px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
              />
            )}
          </div>
        </div>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      {model.state !== "ready" && (
        <ModelStatus lang={lang} model={model} size={remover.size} onRetry={remover.retry} onCancel={cancel} />
      )}
      {current && (
        <div className="grid place-items-center rounded-xl bg-muted p-4 sm:p-6">
          {current.cutout || current.preview ? (
            <img
              key={current.cutout?.url ?? current.preview}
              src={current.cutout?.url ?? current.preview}
              alt=""
              className={cn("max-h-80 max-w-full", !current.cutout && "opacity-40")}
              style={current.cutout ? surface : undefined}
            />
          ) : (
            <div className="h-80" />
          )}
        </div>
      )}
      <FileList>
        {items.map((item) => (
          <FileRow
            key={item.id}
            icon={
              <RowImage
                item={item}
                surface={surface}
                selection={several ? { active: current?.id === item.id, onSelect: () => setSelected(item.id) } : undefined}
              />
            }
            name={item.file.name}
            meta={meta(item)}
          >
            {item.status === "done" && item.cutout && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.download}: ${item.file.name}`}
                onClick={() => save([item as Done])}
              >
                <DownloadIcon />
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
              <XIcon />
            </Button>
          </FileRow>
        ))}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={() => save(done)}>
          <DownloadIcon />
          {done.length > 1 ? t.downloadAll : t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {saveFailed ? <span className="text-destructive">{t.saveFailed}</span> : t.formats[background]}
        </p>
      </div>
      {resultFiles && <ContinueWith files={() => resultFiles} />}
    </div>
  );
}
