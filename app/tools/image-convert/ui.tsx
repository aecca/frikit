import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { type Thumb, ThumbStrip } from "~/components/thumb-strip";
import { Working, WorkingButton } from "~/components/working";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { codecProblem } from "~/lib/codecs/client";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { type Encoding, encodings, formatLabel, isHeif } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import { useSteadyProgress } from "~/lib/steady-progress";
import { convertImage, convertOnColor, paintsBackground, targets, white } from "./logic";
import { useLinkedObject } from "~/lib/tool-options";

type Texts = Messages["tools"]["image-convert"]["ui"];
type Fill = "white" | "black" | "color";
type Settings = { target: Encoding; quality: number; fill: Fill; color: string };
type Converted = { blob: Blob; name: string; kept: boolean; flattened: boolean };
type Output = { key: string; converted?: Converted; offline?: boolean };
type Item = { id: string; file: File; preview?: string; unreadable?: boolean; transparent?: boolean; output?: Output };
type Done = Item & { output: { key: string; converted: Converted } };

const fills: Fill[] = ["white", "black", "color"];

const startSettings: Settings = { target: "jpeg", quality: 90, fill: "white", color: "#2563eb" };

function backgroundOf({ fill, color }: Settings) {
  if (fill === "color") return color;
  return fill === "black" ? "#000000" : white;
}

function keyOf(settings: Settings, transparent?: boolean) {
  const base = encodings[settings.target].lossy ? `${settings.target}:${settings.quality}` : settings.target;
  const background = backgroundOf(settings);
  return transparent && paintsBackground(settings.target, background) ? `${base}:${background}` : base;
}

function currentOf(item: Item, settings: Settings) {
  return item.output?.key === keyOf(settings, item.transparent) ? item.output : undefined;
}

async function convertWith(item: Item, settings: Settings, signal: AbortSignal): Promise<Converted> {
  const background = backgroundOf(settings);
  const painted = paintsBackground(settings.target, background);
  if (painted && item.transparent) return convertOnColor(item.file, settings.quality, background, signal);
  const converted = await convertImage(item.file, settings.target, settings.quality, signal);
  return converted.flattened && painted ? convertOnColor(item.file, settings.quality, background, signal) : converted;
}

async function patchFor(item: Item, settings: Settings, signal: AbortSignal): Promise<Partial<Item> | undefined> {
  try {
    const converted = await convertWith(item, settings, signal);
    const transparent = item.transparent || converted.flattened;
    return { transparent, output: { key: keyOf(settings, transparent), converted } };
  } catch (error) {
    if (signal.aborted) return undefined;
    const problem = codecProblem(error);
    if (problem === "unreadable") return { unreadable: true };
    return { output: { key: keyOf(settings, item.transparent), offline: problem === "offline" } };
  }
}

function useConverting(settings: Settings) {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previews = usePreviews();
  const run = settings.target === "jpeg" ? `${keyOf(settings)}:${backgroundOf(settings)}` : keyOf(settings);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  const convert = useEffectEvent((signal: AbortSignal) =>
    mapLimit(items, 1, async (item) => {
      if (signal.aborted || item.unreadable || currentOf(item, settings)) return;
      const patch = await patchFor(item, settings, signal);
      if (!patch || signal.aborted) return;
      const blob = patch.output?.converted?.blob;
      update(item.id, blob && !item.preview ? { ...patch, preview: previews.track(blob) } : patch);
    }),
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => convert(controller.signal), 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [run, items.length]);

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
  return { run, items, selected, select: setSelectedId, add, remove };
}

export default function ImageConvert({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-convert"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [settings, setSettings] = useLinkedObject("image-convert", startSettings, { format: "target", quality: "quality" });
  const job = useConverting(settings);
  const { items, selected } = job;
  const done = items.filter((item): item is Done => currentOf(item, settings)?.converted !== undefined);
  const pending = (item: Item) => !item.unreadable && !currentOf(item, settings);
  const busy = items.some(pending);
  const progress = useSteadyProgress(items.filter((item) => !pending(item)).length, items.length, { key: job.run, guess: 400 });
  const ready = !busy && done.length > 0;

  function downloadAll() {
    if (done.length === 1) return saveBlob(done[0].output.converted.blob, done[0].output.converted.name);
    return saveFiles(
      done.map((item) => item.output.converted),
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
        <CanvasBar title={selected.file.name} meta={facts(selected, settings, t, locale)}>
          {items.length > 1 && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => job.remove(selected)}>
              <XIcon />
            </Button>
          )}
          <FileDrop lang={lang} kind="image" multiple compact onFiles={job.add} />
        </CanvasBar>
        <ConvertPreview key={selected.id} item={selected} settings={settings} locale={locale} working={pending(selected)} />
        {items.length > 1 && <ThumbStrip items={items.map((item) => thumb(item, settings, locale))} selectedId={selected.id} onSelect={job.select} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        <FormatControls settings={settings} transparent={items.some((item) => item.transparent)} onChange={setSettings} />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary done={done} busy={busy} target={settings.target} locale={locale} />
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
              files={() => done.map(({ output: { converted } }) => new File([converted.blob], converted.name, { type: converted.blob.type }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function facts(item: Item, settings: Settings, t: Texts, locale: string) {
  const converted = currentOf(item, settings)?.converted;
  const size = formatBytes(item.file.size, locale);
  if (!converted) return size;
  const to = encodings[settings.target].label;
  if (converted.kept) return `${t.already(to)} · ${size}`;
  const from = formatLabel(item.file);
  return `${from ? `${from} → ` : ""}${to} · ${size} → ${formatBytes(converted.blob.size, locale)}`;
}

function thumb(item: Item, settings: Settings, locale: string): Thumb {
  const output = currentOf(item, settings);
  const failed = item.unreadable || (output !== undefined && !output.converted);
  const note = output?.converted ? formatBytes(output.converted.blob.size, locale) : failed ? "—" : "…";
  return { id: item.id, name: item.file.name, preview: item.preview, failed, note };
}

function ConvertPreview({ item, settings, locale, working }: { item: Item; settings: Settings; locale: string; working: boolean }) {
  const messages = useMessages();
  const t = messages.tools["image-convert"].ui;
  const output = currentOf(item, settings);
  const afterUrl = useObjectUrl(output?.converted?.blob ?? null);
  if (item.unreadable || (output && !output.converted)) {
    return (
      <CanvasProblem icon={<ImageOffIcon />}>{item.unreadable ? t.unreadable : output?.offline ? messages.app.offlineFirstUse : t.failed}</CanvasProblem>
    );
  }
  const after = output?.converted;
  return (
    <CompareView
      before={isHeif(item.file) ? undefined : item.preview}
      after={afterUrl ?? undefined}
      afterSurface="checkers"
      beforeLabel={`${formatLabel(item.file) || t.original} · ${formatBytes(item.file.size, locale)}`}
      afterLabel={`${encodings[settings.target].label}${after ? ` · ${formatBytes(after.blob.size, locale)}` : ""}`}
      label={t.compare}
    >
      {working && <Working className={stageCover} title={t.working} />}
    </CompareView>
  );
}

function FormatControls({ settings, transparent, onChange }: { settings: Settings; transparent: boolean; onChange: (settings: Settings) => void }) {
  const t = useMessages().tools["image-convert"].ui;
  const id = useId();
  return (
    <>
      <PanelGroup label={t.convertTo} labelId={`${id}-format`}>
        <SegmentedControl
          aria-labelledby={`${id}-format`}
          value={settings.target}
          onValueChange={(target) => onChange({ ...settings, target })}
          options={targets.map((format) => ({ value: format, label: encodings[format].label }))}
        />
      </PanelGroup>
      {encodings[settings.target].lossy && (
        <PanelGroup label={t.quality} labelId={`${id}-quality`} value={`${settings.quality} %`}>
          <Slider
            aria-labelledby={`${id}-quality`}
            min={10}
            max={100}
            step={5}
            value={[settings.quality]}
            onValueChange={(value) => onChange({ ...settings, quality: Array.isArray(value) ? value[0] : value })}
            className="flex h-8 items-center"
          />
        </PanelGroup>
      )}
      {settings.target === "jpeg" && transparent && <BackgroundControl settings={settings} onChange={onChange} />}
    </>
  );
}

function BackgroundControl({ settings, onChange }: { settings: Settings; onChange: (settings: Settings) => void }) {
  const t = useMessages().tools["image-convert"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.background} labelId={`${id}-background`}>
      <SegmentedControl
        aria-labelledby={`${id}-background`}
        value={settings.fill}
        onValueChange={(fill) => onChange({ ...settings, fill })}
        options={fills.map((value) => ({ value, label: t.backgrounds[value] }))}
      />
      {settings.fill === "color" && (
        <div className="flex items-center gap-2.5 pt-1">
          <input
            type="color"
            aria-label={t.pickColor}
            value={settings.color}
            onChange={(event) => onChange({ ...settings, color: event.target.value })}
            className="h-9 w-12 cursor-pointer rounded-lg border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 [&::-moz-color-swatch]:rounded-[5px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
          />
          <span className="font-mono text-xs text-muted-foreground uppercase">{settings.color}</span>
        </div>
      )}
    </PanelGroup>
  );
}

function Summary({ done, busy, target, locale }: { done: Done[]; busy: boolean; target: Encoding; locale: string }) {
  const t = useMessages().tools["image-convert"].ui;
  if (busy || done.length === 0) return null;
  const label = encodings[target].label;
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.converted.blob.size, 0);
  const headline = done.length === 1 && done[0].output.converted.kept ? t.already(label) : t.result(done.length, label);
  return (
    <>
      <p className="text-[15px] font-medium">{headline}</p>
      <p className="text-sm text-muted-foreground tabular-nums">{t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}</p>
    </>
  );
}
