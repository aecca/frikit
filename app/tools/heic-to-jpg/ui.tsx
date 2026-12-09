import { useEffect, useEffectEvent, useId, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { codecProblem } from "~/lib/codecs/client";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { formatLabel, isHeif } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import { useSteadyProgress } from "~/lib/steady-progress";
import { defaultQuality, toJpg } from "./logic";
import { ProgressStrip, type Tile } from "./progress-strip";
import { useLinkedOption } from "~/lib/tool-options";

type Texts = Messages["tools"]["heic-to-jpg"]["ui"];
type Converted = { blob: Blob; name: string; kept: boolean };
type Output = { quality: number; converted?: Converted; offline?: boolean };
type Item = { id: string; file: File; preview?: string; unreadable?: boolean; output?: Output };
type Done = Item & { output: { quality: number; converted: Converted } };

function currentOf(item: Item, quality: number) {
  return item.output?.quality === quality ? item.output : undefined;
}

async function patchFor(item: Item, quality: number, signal: AbortSignal): Promise<Partial<Item> | undefined> {
  try {
    return { output: { quality, converted: await toJpg(item.file, quality, signal) } };
  } catch (error) {
    if (signal.aborted) return undefined;
    const problem = codecProblem(error);
    return problem === "unreadable" ? { unreadable: true } : { output: { quality, offline: problem === "offline" } };
  }
}

function useConverting(quality: number) {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previews = usePreviews();

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  const convert = useEffectEvent((signal: AbortSignal) =>
    mapLimit(items, 1, async (item) => {
      if (signal.aborted || item.unreadable || currentOf(item, quality)) return;
      const patch = await patchFor(item, quality, signal);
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
  }, [quality, items.length]);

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
  return { items, selected, select: setSelectedId, add, remove };
}

export default function HeicToJpg({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["heic-to-jpg"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [quality, setQuality] = useLinkedOption("heic-to-jpg", "quality", defaultQuality);
  const job = useConverting(quality);
  const { items, selected } = job;
  const done = items.filter((item): item is Done => currentOf(item, quality)?.converted !== undefined);
  const pending = items.filter((item) => !item.unreadable && !currentOf(item, quality));
  const readable = items.filter((item) => !item.unreadable).length;
  const ready = pending.length === 0 && done.length > 0;
  const workingId = pending[0]?.id;
  const progress = useSteadyProgress(items.length - pending.length, items.length, { key: String(quality), guess: 900 });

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
        <CanvasBar title={selected.file.name} meta={facts(selected, quality, t, locale)}>
          {items.length > 1 && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => job.remove(selected)}>
              <XIcon />
            </Button>
          )}
          <FileDrop lang={lang} kind="image" multiple compact onFiles={job.add} />
        </CanvasBar>
        <PhotoPreview key={selected.id} item={selected} quality={quality} working={selected.id === workingId} locale={locale} />
        {items.length > 1 && (
          <ProgressStrip tiles={items.map((item) => tile(item, quality, workingId, t, locale))} selectedId={selected.id} onSelect={job.select} />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <PanelGroup label={t.quality} labelId={`${id}-quality`} value={`${quality} %`}>
          <Slider
            aria-labelledby={`${id}-quality`}
            min={10}
            max={100}
            step={5}
            value={[quality]}
            onValueChange={(value) => setQuality(Array.isArray(value) ? value[0] : value)}
            className="flex h-8 items-center"
          />
        </PanelGroup>
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary done={done} pending={pending.length} locale={locale} />
          </div>
          {pending.length > 0 ? (
            <WorkingButton
              className="w-full"
              label={readable > 1 ? t.progress(readable - pending.length + 1, readable) : t.working}
              value={items.length > 1 ? progress : null}
            />
          ) : (
            <MainButton size="lg" className="w-full" disabled={!ready} onClick={downloadAll}>
              <DownloadIcon />
              {done.length > 1 ? t.downloadAll : t.download}
            </MainButton>
          )}
          {ready && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map(({ output: { converted } }) => new File([converted.blob], converted.name, { type: "image/jpeg" }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function facts(item: Item, quality: number, t: Texts, locale: string) {
  const converted = currentOf(item, quality)?.converted;
  const size = formatBytes(item.file.size, locale);
  if (!converted) return size;
  if (converted.kept) return `${t.already} · ${size}`;
  return `${formatLabel(item.file)} → JPG · ${size} → ${formatBytes(converted.blob.size, locale)}`;
}

function tile(item: Item, quality: number, workingId: string | undefined, t: Texts, locale: string): Tile {
  const output = currentOf(item, quality);
  const base = { id: item.id, name: item.file.name, preview: item.preview };
  if (item.unreadable || (output && !output.converted)) return { ...base, state: "failed", note: "—" };
  if (output?.converted) return { ...base, state: "done", note: formatBytes(output.converted.blob.size, locale) };
  return item.id === workingId ? { ...base, state: "working", note: "…" } : { ...base, state: "waiting", note: t.queued };
}

function PhotoPreview({ item, quality, working, locale }: { item: Item; quality: number; working: boolean; locale: string }) {
  const messages = useMessages();
  const t = messages.tools["heic-to-jpg"].ui;
  const output = currentOf(item, quality);
  const afterUrl = useObjectUrl((output?.converted ?? item.output?.converted)?.blob ?? null);
  if (item.unreadable || (output && !output.converted)) {
    return (
      <CanvasProblem icon={<ImageOffIcon />}>{item.unreadable ? t.unreadable : output?.offline ? messages.app.offlineFirstUse : t.failed}</CanvasProblem>
    );
  }
  const before = isHeif(item.file) ? undefined : item.preview;
  const status = output ? null : working ? t.working : t.queued;
  if (!before && !afterUrl) return <Working className="flex-1 @2xl/main:min-h-(--stage-h)" title={status ?? t.working} />;
  const converted = output?.converted;
  return (
    <CompareView
      className="content-center @2xl/main:min-h-(--stage-h)"
      before={before}
      after={afterUrl ?? undefined}
      beforeLabel={formatLabel(item.file)}
      afterLabel={converted ? `JPG · ${formatBytes(converted.blob.size, locale)}` : "JPG"}
      label={t.compare}
    >
      {status && <Working className={stageCover} title={status} />}
    </CompareView>
  );
}

function Summary({ done, pending, locale }: { done: Done[]; pending: number; locale: string }) {
  const t = useMessages().tools["heic-to-jpg"].ui;
  if (pending > 0 || done.length === 0) return null;
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.converted.blob.size, 0);
  return (
    <>
      <p className="text-[15px] font-medium text-pretty">{t.ready(done.length)}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {formatBytes(before, locale)} → {formatBytes(after, locale)}
      </p>
    </>
  );
}
