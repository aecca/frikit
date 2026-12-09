import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { type Thumb, ThumbStrip } from "~/components/thumb-strip";
import { Working, WorkingButton } from "~/components/working";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { codecProblem } from "~/lib/codecs/client";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import { useSteadyProgress } from "~/lib/steady-progress";
import { type ToolOptions, useLinkedOptions } from "~/lib/tool-options";
import {
  enlarges,
  maxSide,
  parsePixels,
  resizedSize,
  resizeImage,
  type Side,
  type Sizing,
  shownSizing,
  sizingTarget,
  type Target,
  targetKey,
} from "./logic";

type Mode = "percent" | "size";
type Settings = { mode: Mode; percent: number; sizing: Sizing };
type Resized = { blob: Blob; name: string; from: Size; to: Size; capped: boolean };
type Output = { key: string; resized?: Resized; offline?: boolean };
type Item = { id: string; file: File; preview?: string; source?: Size; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; resized: Resized } };

function startSettings({ width, height, percent = 50 }: ToolOptions<"image-resize">): Settings {
  const sized = width !== undefined || height !== undefined;
  return {
    mode: sized ? "size" : "percent",
    percent,
    sizing: {
      width: width === undefined ? "" : String(width),
      height: height === undefined ? "" : String(height),
      side: width === undefined && height !== undefined ? "height" : "width",
      lock: width === undefined || height === undefined,
    },
  };
}

function linkSettings({ mode, percent, sizing }: Settings, locale: string): ToolOptions<"image-resize"> {
  if (mode === "percent") return { percent };
  const width = parsePixels(sizing.width, locale).value ?? undefined;
  const height = parsePixels(sizing.height, locale).value ?? undefined;
  if (!sizing.lock) return { width, height };
  return sizing.side === "width" ? { width } : { height };
}

function targetOf({ mode, percent, sizing }: Settings, locale: string): Target | null {
  return mode === "percent" ? { mode, percent } : sizingTarget(sizing, locale);
}

function dimensions(size: Size) {
  return `${size.width} × ${size.height}`;
}

function planned(item: Item, target: Target | null) {
  return item.source && target ? resizedSize(item.source, target) : undefined;
}

async function patchFor(item: Item, target: Target | null, signal: AbortSignal): Promise<Partial<Item> | undefined> {
  if (!target) {
    try {
      const bitmap = await decodeImage(item.file);
      const source = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return { source };
    } catch (error) {
      return codecProblem(error) === "offline" ? undefined : { unreadable: true };
    }
  }
  try {
    const resized = await resizeImage(item.file, target, signal);
    return { source: resized.from, output: { key: targetKey(target), resized } };
  } catch (error) {
    if (signal.aborted) return undefined;
    const problem = codecProblem(error);
    return problem === "unreadable" ? { unreadable: true } : { output: { key: targetKey(target), offline: problem === "offline" } };
  }
}

function useResizing(target: Target | null, delay: number) {
  const key = target && targetKey(target);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previews = usePreviews();

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  const resize = useEffectEvent((signal: AbortSignal) =>
    mapLimit(items, 1, async (item) => {
      if (signal.aborted || item.unreadable || (key === null ? item.source : item.output?.key === key)) return;
      const patch = await patchFor(item, target, signal);
      if (!patch || signal.aborted) return;
      const blob = patch.output?.resized?.blob;
      update(item.id, blob && !item.preview ? { ...patch, preview: previews.track(blob) } : patch);
    }),
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => resize(controller.signal), delay);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, delay, items.length]);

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

  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  return { key, items, selected, select: setSelectedId, add, remove };
}

export default function ImageResize({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-resize"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [settings, setSettings] = useLinkedOptions("image-resize", {
    keys: ["width", "height", "percent"],
    start: startSettings,
    link: (settings) => linkSettings(settings, locale),
  });
  const target = targetOf(settings, locale);
  const job = useResizing(target, settings.mode === "size" ? 400 : 150);
  const { key, items, selected } = job;
  const done = items.filter((item): item is Done => item.output?.key === key && item.output.resized !== undefined);
  const pending = (item: Item) => !item.unreadable && (key === null ? !item.source : item.output?.key !== key);
  const busy = items.some(pending);
  const working = key !== null && busy;
  const progress = useSteadyProgress(items.filter((item) => !pending(item)).length, items.length, { key: key ?? "", guess: 800 });
  const ready = key !== null && !busy && done.length > 0;

  function downloadAll() {
    if (done.length === 1) return saveBlob(done[0].output.resized.blob, done[0].output.resized.name);
    return saveFiles(
      done.map((item) => item.output.resized),
      t.zipName,
    );
  }

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={job.add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={selected.file.name}>
        <CanvasBar title={selected.file.name} meta={facts(selected, target, key, locale)}>
          {items.length > 1 && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => job.remove(selected)}>
              <XIcon />
            </Button>
          )}
          <FileDrop lang={lang} kind="image" multiple compact onFiles={job.add} />
        </CanvasBar>
        <ResizePreview key={selected.id} item={selected} resultKey={key} working={key !== null && pending(selected)} />
        {items.length > 1 && <ThumbStrip items={items.map((item) => thumb(item, target, key))} selectedId={selected.id} onSelect={job.select} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <SizeControls settings={settings} source={selected.source} locale={locale} onChange={setSettings} />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary items={items} selected={selected} target={target} done={done} busy={busy} locale={locale} />
          </div>
          {working ? (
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
              files={() => done.map(({ output: { resized } }) => new File([resized.blob], resized.name, { type: resized.blob.type }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function facts(item: Item, target: Target | null, key: string | null, locale: string) {
  if (!item.source) return formatBytes(item.file.size, locale);
  const to = planned(item, target)?.size;
  const sizes = to ? `${dimensions(item.source)} → ${dimensions(to)} px` : `${dimensions(item.source)} px`;
  const resized = item.output?.key === key ? item.output.resized : undefined;
  return resized ? `${sizes} · ${formatBytes(resized.blob.size, locale)}` : sizes;
}

function thumb(item: Item, target: Target | null, key: string | null): Thumb {
  const failed = item.unreadable || (item.output?.key === key && !item.output.resized);
  const size = planned(item, target)?.size;
  const note = failed || !target ? "—" : size ? `${size.width}×${size.height}` : "…";
  return { id: item.id, name: item.file.name, preview: item.preview, failed, note };
}

function ResizePreview({ item, resultKey, working }: { item: Item; resultKey: string | null; working: boolean }) {
  const messages = useMessages();
  const t = messages.tools["image-resize"].ui;
  const output = item.output?.key === resultKey ? item.output : undefined;
  const afterUrl = useObjectUrl(output?.resized?.blob ?? null);
  if (item.unreadable || (output && !output.resized)) {
    return (
      <CanvasProblem icon={<ImageOffIcon />}>{item.unreadable ? t.unreadable : output?.offline ? messages.app.offlineFirstUse : t.failed}</CanvasProblem>
    );
  }
  const resized = output?.resized;
  return (
    <CompareView
      before={isHeif(item.file) ? undefined : item.preview}
      after={afterUrl ?? undefined}
      beforeLabel={resized ? dimensions(resized.from) : ""}
      afterLabel={resized ? dimensions(resized.to) : ""}
      label={t.compare}
    >
      {working && <Working className={stageCover} title={t.working} />}
    </CompareView>
  );
}

function SizeControls({
  settings,
  source,
  locale,
  onChange,
}: {
  settings: Settings;
  source?: Size;
  locale: string;
  onChange: (settings: Settings) => void;
}) {
  const t = useMessages().tools["image-resize"].ui;
  const id = useId();
  return (
    <>
      <PanelGroup label={t.size} labelId={`${id}-mode`}>
        <SegmentedControl
          aria-labelledby={`${id}-mode`}
          value={settings.mode}
          onValueChange={(mode) => onChange({ ...settings, mode })}
          options={[
            { value: "percent", label: t.byPercent },
            { value: "size", label: t.bySize },
          ]}
        />
      </PanelGroup>
      {settings.mode === "percent" ? (
        <PanelGroup label={t.percent} labelId={`${id}-percent`} value={`${settings.percent} %`}>
          <Slider
            aria-labelledby={`${id}-percent`}
            min={10}
            max={100}
            step={5}
            value={[settings.percent]}
            onValueChange={(value) => onChange({ ...settings, percent: Array.isArray(value) ? value[0] : value })}
            className="flex h-8 items-center"
          />
        </PanelGroup>
      ) : (
        <PixelControls sizing={settings.sizing} source={source} locale={locale} onChange={(sizing) => onChange({ ...settings, sizing })} />
      )}
    </>
  );
}

function PixelControls({
  sizing,
  source,
  locale,
  onChange,
}: {
  sizing: Sizing;
  source?: Size;
  locale: string;
  onChange: (sizing: Sizing) => void;
}) {
  const t = useMessages().tools["image-resize"].ui;
  const id = useId();
  const shown = shownSizing(sizing, source, locale);
  const invalid = (side: Side) => (!sizing.lock || sizing.side === side) && parsePixels(sizing[side], locale).invalid;
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2.5">
        <PixelField
          id={`${id}-width`}
          label={t.width}
          placeholder={t.automatic}
          value={shown.width}
          invalid={invalid("width")}
          onChange={(width) => onChange({ ...sizing, width, side: "width" })}
        />
        <PixelField
          id={`${id}-height`}
          label={t.height}
          placeholder={t.automatic}
          value={shown.height}
          invalid={invalid("height")}
          onChange={(height) => onChange({ ...sizing, height, side: "height" })}
        />
      </div>
      <Label className="flex w-fit items-center gap-2 text-sm font-normal">
        <Checkbox
          checked={sizing.lock}
          onCheckedChange={(checked) => onChange(checked === true ? { ...sizing, lock: true } : { ...sizing, ...shown, lock: false })}
        />
        {t.keepRatio}
      </Label>
    </div>
  );
}

function PixelField({
  id,
  label,
  placeholder,
  value,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          className="h-9 tabular-nums"
        />
        <span className="text-xs text-muted-foreground">px</span>
      </div>
    </div>
  );
}

function notices(items: Item[], target: Target | null) {
  let capped = false;
  let larger = 0;
  for (const item of items) {
    const plan = item.unreadable ? undefined : planned(item, target);
    if (!plan || !item.source) continue;
    capped ||= plan.capped;
    if (enlarges(item.source, plan.size)) larger += 1;
  }
  return { capped, larger };
}

function Summary({
  items,
  selected,
  target,
  done,
  busy,
  locale,
}: {
  items: Item[];
  selected: Item;
  target: Target | null;
  done: Done[];
  busy: boolean;
  locale: string;
}) {
  const t = useMessages().tools["image-resize"].ui;
  if (!target) return <p className="text-sm text-muted-foreground">{t.needSize}</p>;
  const plan = planned(selected, target);
  const readable = items.filter((item) => !item.unreadable).length;
  const headline = items.length > 1 ? t.images(readable) : selected.source && plan ? `${dimensions(selected.source)} → ${dimensions(plan.size)} px` : null;
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.resized.blob.size, 0);
  const { capped, larger } = notices(items, target);
  return (
    <>
      {headline && <p className="text-[15px] font-medium tabular-nums">{headline}</p>}
      {!busy && done.length > 0 && (
        <p className="text-sm text-muted-foreground tabular-nums">{t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}</p>
      )}
      {capped && <p className="mt-1 text-sm text-pretty text-muted-foreground">{t.capped(maxSide)}</p>}
      {larger > 0 && <p className="mt-1 text-sm text-pretty">{t.enlarged(larger)}</p>}
    </>
  );
}
