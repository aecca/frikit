import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { ThumbStrip } from "~/components/thumb-strip";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { codecProblem } from "~/lib/codecs/client";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { type CodecProblem, type Encoding, isHeif } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import { useSteadyProgress } from "~/lib/steady-progress";
import { compressedName, compressImage, compressToSize, type Output, savedPercent } from "./logic";
import { sizeLimit, type ToolOptions, useLinkedOption, useLinkedOptions } from "~/lib/tool-options";

type Target = { fit: "quality" | "size"; quality: number; limit: string; unit: "KB" | "MB" };
type Result = { key: string; blob: Blob; format: Encoding; kept: boolean; scaled?: boolean; fits?: boolean };
type Item = { id: string; file: File; preview?: string; result?: Result; problem?: CodecProblem };
type Done = Item & { result: Result };

function startTarget({ size, quality = 75 }: ToolOptions<"image-compress">): Target {
  return size ? { fit: "size", quality, limit: String(size.value), unit: size.unit } : { fit: "quality", quality, limit: "500", unit: "KB" };
}

function linkTarget(target: Target): ToolOptions<"image-compress"> {
  return target.fit === "size" ? { size: sizeLimit(Number(target.limit.replace(",", ".")), target.unit) } : { quality: target.quality };
}

function limitBytes({ fit, limit, unit }: Target) {
  if (fit !== "size") return null;
  const value = Number(limit.replace(",", "."));
  return value > 0 ? Math.round(value * (unit === "MB" ? 1_000_000 : 1_000)) : null;
}

function shrink(file: File, output: Output, quality: number, bytes: number | null, signal: AbortSignal) {
  return bytes === null ? compressImage(file, output, quality, signal) : compressToSize(file, output, bytes, signal);
}

export default function ImageCompress({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-compress"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [output, setOutput] = useLinkedOption("image-compress", "format", "original");
  const [target, setTarget] = useLinkedOptions("image-compress", { keys: ["size", "quality"], start: startTarget, link: linkTarget });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const bytes = limitBytes(target);
  const waiting = target.fit === "size" && bytes === null;
  const key = target.fit === "size" ? `${output}:max:${bytes}` : `${output}:${target.quality}`;
  const previews = usePreviews();

  const compress = useEffectEvent(async (signal: AbortSignal) => {
    if (waiting) return;
    await mapLimit(items, 1, async (item) => {
      if (signal.aborted || item.problem === "unreadable" || item.result?.key === key) return;
      try {
        const result = await shrink(item.file, output, target.quality, bytes, signal);
        if (!signal.aborted) update(item.id, { result: { key, ...result }, problem: undefined, preview: item.preview ?? previews.track(result.blob) });
      } catch (error) {
        if (!signal.aborted) update(item.id, { problem: codecProblem(error) });
      }
    });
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
  const pending = (item: Item) => !waiting && !item.problem && item.result?.key !== key;
  const busy = items.some(pending);
  const progress = useSteadyProgress(items.filter((item) => !pending(item)).length, items.length, { key, guess: 600 });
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
        <CanvasBar title={selected.file.name} meta={sizes(selected) ?? formatBytes(selected.file.size, locale)}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => remove(selected)}>
            <XIcon />
          </Button>
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </CanvasBar>
        <Preview key={selected.id} item={selected} result={selected.result?.key === key ? selected.result : undefined} working={pending(selected)} />
        {items.length > 1 && (
          <ThumbStrip
            items={items.map((item) => ({ id: item.id, name: item.file.name, preview: item.preview, failed: Boolean(item.problem), note: saving(item) }))}
            selectedId={selected.id}
            onSelect={setSelectedId}
          />
        )}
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
          {busy ? (
            <WorkingButton className="w-full" label={t.working} value={items.length > 1 ? progress : null} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={!ready} onClick={downloadAll}>
              <DownloadIcon />
              {done.length > 1 ? t.downloadAll : t.download}
            </MainButton>
          )}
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

function Preview({ item, result, working }: { item: Item; result?: Result; working: boolean }) {
  const messages = useMessages();
  const t = messages.tools["image-compress"].ui;
  const afterUrl = useObjectUrl(item.problem ? null : (result?.blob ?? null));
  if (item.problem) {
    return <CanvasProblem icon={<ImageOffIcon />}>{item.problem === "offline" ? messages.app.offlineFirstUse : t[item.problem]}</CanvasProblem>;
  }
  return (
    <CompareView
      before={isHeif(item.file) ? undefined : item.preview}
      after={afterUrl ?? undefined}
      beforeLabel={t.original}
      afterLabel={t.compressed}
      label={t.compare}
    >
      {working && <Working className={stageCover} title={t.working} />}
    </CompareView>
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
  if (busy || done.length === 0) return null;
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
