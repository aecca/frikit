import { cn } from "cn";
import { DownloadIcon, ImageOffIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { CodecError } from "~/lib/codecs/client";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { type Encoding, isHeif } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { planStep } from "~/lib/plan";
import { compressedName, compressImage, compressToSize, type Output, savedPercent } from "./logic";

type Problem = "unreadable" | "failed";
type Target = { fit: "quality" | "size"; quality: number; limit: string; unit: "KB" | "MB" };
type Result = { key: string; blob: Blob; format: Encoding; kept: boolean; scaled?: boolean; fits?: boolean };
type Item = { id: string; file: File; preview?: string; result?: Result; problem?: Problem };
type Done = Item & { result: Result };

function plannedTarget(): Target {
  const size = planStep("image-compress")?.size;
  return size
    ? { fit: "size", quality: 75, limit: String(size.value), unit: size.unit }
    : { fit: "quality", quality: 75, limit: "500", unit: "KB" };
}

function limitBytes({ fit, limit, unit }: Target) {
  if (fit !== "size") return null;
  const value = Number(limit.replace(",", "."));
  return value > 0 ? Math.round(value * (unit === "MB" ? 1_000_000 : 1_000)) : null;
}

function shrink(file: File, output: Output, quality: number, bytes: number | null, signal: AbortSignal) {
  return bytes === null ? compressImage(file, output, quality, signal) : compressToSize(file, output, bytes, signal);
}

function problemOf(error: unknown): Problem {
  return error instanceof CodecError && error.problem === "unreadable" ? "unreadable" : "failed";
}

export default function ImageCompress({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-compress"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [output, setOutput] = useState<Output>("original");
  const [target, setTarget] = useState(plannedTarget);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const bytes = limitBytes(target);
  const waiting = target.fit === "size" && bytes === null;
  const key = target.fit === "size" ? `${output}:max:${bytes}` : `${output}:${target.quality}`;
  const previews = usePreviews();

  const compress = useEffectEvent(async (signal: AbortSignal) => {
    if (waiting) return;
    for (const item of items) {
      if (signal.aborted) return;
      if (item.problem === "unreadable" || item.result?.key === key) continue;
      try {
        const result = await shrink(item.file, output, target.quality, bytes, signal);
        if (!signal.aborted) update(item.id, { result: { key, ...result }, problem: undefined, preview: item.preview ?? previews.track(result.blob) });
      } catch (error) {
        if (!signal.aborted) update(item.id, { problem: problemOf(error) });
      }
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => compress(controller.signal), 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
    setSelectedId(added[0]?.id ?? null);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems(rest);
    setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  function name(item: Done) {
    return compressedName(item.file.name, item.result.format, texts.suffix);
  }

  const done = items.filter((item): item is Done => item.result?.key === key && !item.problem);
  const busy = !waiting && items.some((item) => !item.problem && item.result?.key !== key);
  const ready = !waiting && !busy && done.length > 0;
  const selected = items.find((item) => item.id === selectedId) ?? items[0];

  function sizes(item: Item) {
    if (item.result?.key !== key) return undefined;
    const { blob, kept } = item.result;
    if (kept) return `${t.optimized} · ${formatBytes(blob.size, locale)}`;
    return `${formatBytes(item.file.size, locale)} → ${formatBytes(blob.size, locale)}`;
  }

  function saving(item: Item) {
    if (item.problem) return "—";
    if (item.result?.key !== key) return "…";
    if (target.fit === "size") return formatBytes(item.result.blob.size, locale);
    return `−${Math.max(0, savedPercent(item.file.size, item.result.blob.size))} %`;
  }

  function downloadAll() {
    if (done.length === 1) return saveBlob(done[0].result.blob, name(done[0]));
    return saveFiles(done.map((item) => ({ name: name(item), blob: item.result.blob })), t.zipName);
  }

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={selected.file.name}>
        <CanvasBar title={selected.file.name} meta={items.length > 1 ? sizes(selected) : undefined}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => remove(selected)}>
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>
        <Preview key={selected.id} item={selected} result={selected.result?.key === key ? selected.result : undefined} />
        {items.length > 1 && <Strip items={items} selected={selected} onSelect={setSelectedId} note={saving} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={output}
            onValueChange={setOutput}
            options={[
              { value: "original", label: t.original },
              { value: "jpeg", label: "JPG" },
              { value: "webp", label: "WebP" },
            ]}
          />
        </PanelGroup>
        <FitControls target={target} invalid={waiting} onChange={(patch) => setTarget((current) => ({ ...current, ...patch }))} />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary done={done} waiting={waiting} busy={busy} locale={locale} />
          </div>
          <Button size="lg" className="w-full" disabled={!ready} onClick={downloadAll}>
            <DownloadIcon />
            {done.length > 1 ? t.downloadAll : t.download}
          </Button>
          {ready && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map((item) => new File([item.result.blob], name(item), { type: item.result.blob.type }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Preview({ item, result }: { item: Item; result?: Result }) {
  const t = useMessages().tools["image-compress"].ui;
  const afterUrl = useObjectUrl(item.problem ? null : (result?.blob ?? null));
  if (item.problem) {
    return (
      <div className="grid min-h-[min(55dvh,26rem)] flex-1 place-content-center justify-items-center gap-3 text-center">
        <ImageOffIcon className="size-8 stroke-[1.5] text-muted-foreground" />
        <p className="text-sm text-destructive">{t[item.problem]}</p>
      </div>
    );
  }
  return (
    <CompareView
      before={isHeif(item.file) ? undefined : item.preview}
      after={afterUrl ?? undefined}
      beforeLabel={t.original}
      afterLabel={t.compressed}
      label={t.compare}
    />
  );
}

function Strip({ items, selected, onSelect, note }: { items: Item[]; selected: Item; onSelect: (id: string) => void; note: (item: Item) => string }) {
  return (
    <ul className="flex gap-2 overflow-x-auto p-0.5 pb-1 [scrollbar-width:thin]">
      {items.map((item) => (
        <li key={item.id} className="shrink-0">
          <button
            type="button"
            aria-pressed={item.id === selected.id}
            aria-label={item.file.name}
            title={item.file.name}
            onClick={() => onSelect(item.id)}
            className="group grid w-16 gap-1 rounded-md text-center outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="grid size-16 place-items-center overflow-hidden rounded-md bg-background ring-1 ring-foreground/10 transition-shadow group-aria-pressed:ring-2 group-aria-pressed:ring-foreground">
              {item.preview && !item.problem ? (
                <img src={item.preview} alt="" className="size-full object-cover" />
              ) : (
                <ImageOffIcon className="size-5 text-muted-foreground" />
              )}
            </span>
            <span className={cn("text-xs tabular-nums", item.problem ? "text-destructive" : "text-muted-foreground")}>{note(item)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function FitControls({ target, invalid, onChange }: { target: Target; invalid: boolean; onChange: (patch: Partial<Target>) => void }) {
  const t = useMessages().tools["image-compress"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.adjustBy} labelId={`${id}-fit`}>
      <SegmentedControl
        aria-labelledby={`${id}-fit`}
        value={target.fit}
        onValueChange={(fit) => onChange({ fit })}
        options={[
          { value: "quality", label: t.quality },
          { value: "size", label: t.maxSize },
        ]}
      />
      {target.fit === "quality" ? (
        <div className="flex items-center gap-3">
          <Slider
            aria-label={t.quality}
            min={10}
            max={100}
            step={5}
            value={[target.quality]}
            onValueChange={(value) => onChange({ quality: Array.isArray(value) ? value[0] : value })}
            className="flex h-8 flex-1 items-center"
          />
          <span className="w-11 text-right text-sm text-muted-foreground tabular-nums">{target.quality} %</span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <NumberField label={t.maxSize} value={target.limit} onChange={(limit) => onChange({ limit })} aria-invalid={invalid} className="w-24" />
          <SegmentedControl
            aria-label={t.unit}
            value={target.unit}
            onValueChange={(unit) => onChange({ unit })}
            options={[
              { value: "KB", label: "KB" },
              { value: "MB", label: "MB" },
            ]}
          />
        </div>
      )}
    </PanelGroup>
  );
}

function Summary({ done, waiting, busy, locale }: { done: Done[]; waiting: boolean; busy: boolean; locale: string }) {
  const t = useMessages().tools["image-compress"].ui;
  if (waiting) return <p className="text-sm text-muted-foreground">{t.typeSize}</p>;
  if (busy || done.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {t.working}
      </p>
    );
  }
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.result.blob.size, 0);
  return (
    <>
      <p className="text-[15px] font-medium tabular-nums">
        {formatBytes(before, locale)} → {formatBytes(after, locale)}
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {after < before ? t.saved(formatBytes(before - after, locale), savedPercent(before, after)) : t.nothingSaved}
      </p>
      {done.some((item) => item.result.fits === false) ? (
        <p className="mt-1 text-sm text-pretty text-destructive">{t.missed}</p>
      ) : (
        done.some((item) => item.result.scaled) && <p className="mt-1 text-sm text-pretty text-muted-foreground">{t.scaled}</p>
      )}
    </>
  );
}
