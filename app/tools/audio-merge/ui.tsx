import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";
import { ClipList } from "~/components/clip-list";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileMusicIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem } from "~/lib/files";
import { type Target, targets } from "~/lib/media/audio-conversion";
import { canProcessAudio, inspectMedia, keepMedia, MediaError, problemOf, readSignature } from "~/lib/media/client";
import { enabledButton, useJoin, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { extensionLabel, type MediaProblem } from "~/lib/media/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { audioMergePlan, mergedLength, type Pause, pauses, type Track } from "./logic";

type Item = { id: string; file: File; track?: Track; problem?: MediaProblem };
type Join = ReturnType<typeof useJoin>;

function Actions({
  job,
  result,
  locale,
  loading,
  marked,
  count,
  copy,
  onMerge,
}: {
  job: Join["job"];
  result: Join["result"];
  locale: string;
  loading: boolean;
  marked: boolean;
  count: number;
  copy: boolean;
  onMerge: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["audio-merge"].ui;
  if (job.status === "working") return <WorkingButton label={t.working} value={job.progress || null} />;
  if (result) {
    return (
      <>
        <p className="text-sm text-muted-foreground tabular-nums">
          {result.name} · {formatTime(result.duration, locale)} · {formatBytes(result.file.size, locale)}
        </p>
        <MainButton size="lg" className="w-full" onClick={() => saveBlob(result.file, result.name)}>
          <DownloadIcon />
          {t.download}
        </MainButton>
        <ContinueWith className="w-full justify-center" files={() => [keepMedia(result.file, result.name)]} />
      </>
    );
  }
  const hint = loading ? null : marked ? t.removeBad : count < 2 ? t.needTwo : copy ? t.copy : null;
  return (
    <>
      {job.status === "failed" ? (
        <p role="alert" className="text-sm text-pretty text-destructive">
          {mediaProblem(messages.mediaProblems, job.problem, "audio")}
        </p>
      ) : (
        <p aria-live="polite" className="text-sm text-pretty text-muted-foreground">
          {hint}
        </p>
      )}
      <MainButton size="lg" className="w-full" disabled={loading || marked || count < 2} onClick={onMerge}>
        {t.merge}
      </MainButton>
    </>
  );
}

export default function AudioMerge({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["audio-merge"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const capable = useBrowserValue(canProcessAudio, true);
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<Target>("mp3");
  const [pause, setPause] = useState<Pause>(0);
  const { job, result, discard, join } = useJoin();
  const store = useRef<Item[]>([]);
  const queue = useRef<Promise<void> | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useRefocus(result ?? job.status, () => enabledButton(actions) ?? enabledButton(stage));

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  function commit(next: Item[]) {
    store.current = next;
    setItems(next);
  }

  function update(itemId: string, patch: Partial<Item>) {
    commit(store.current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  async function load(item: Item) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !store.current.some((other) => other.id === item.id)) return;
    try {
      const info = await inspectMedia(item.file, { signal });
      if (!info.audio) throw new MediaError("no-audio");
      if (!(info.duration > 0)) throw new MediaError("unreadable");
      const signature = await readSignature(item.file, { signal });
      update(item.id, { track: { info, signature } });
    } catch (error) {
      if (!signal.aborted) update(item.id, { problem: problemOf(error) });
    }
  }

  function add(files: File[]) {
    discard();
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    commit([...store.current, ...added]);
    for (const item of added) queue.current = (queue.current ?? Promise.resolve()).then(() => load(item));
  }

  function move(from: number, to: number) {
    discard();
    commit(moveItem(store.current, from, to));
  }

  function remove(itemId: string) {
    discard();
    commit(store.current.filter((other) => other.id !== itemId));
  }

  const ready = items.flatMap((item) => (item.track ? [{ item, track: item.track }] : []));
  const tracks = ready.map((entry) => entry.track);
  const plan = audioMergePlan(tracks, target, pause, capable);
  const blocked = new Map(plan.blocked.map((entry) => [ready[entry.index].item.id, entry.problem]));
  const loading = items.some((item) => !item.track && !item.problem);
  const marked = items.some((item) => item.problem) || blocked.size > 0;
  const working = job.status === "working";

  function merge() {
    void join(
      ready.map((entry) => entry.item.file),
      plan.recipe,
      `${t.filename}.${target}`,
    );
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="audio" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  function meta(item: Item) {
    const problem = item.problem ?? blocked.get(item.id);
    if (problem) return <span className="text-destructive">{mediaProblem(messages.mediaProblems, problem, "audio")}</span>;
    if (!item.track) return t.reading;
    return `${formatTime(item.track.info.duration, locale)} · ${formatBytes(item.file.size, locale)}`;
  }

  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  return (
    <Workspace>
      <Canvas aria-label={messages.tools["audio-merge"].name}>
        <CanvasBar title={t.summary(items.length, formatTime(mergedLength(tracks, pause), locale))} meta={formatBytes(totalBytes, locale)}>
          <FileDrop lang={lang} kind="audio" multiple compact onFiles={add} />
        </CanvasBar>
        <div
          ref={stage}
          className="flex flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:min-h-(--stage-h)"
        >
          {working ? (
            <Working className="min-h-80 flex-1" title={t.working} value={job.progress || null} onCancel={discard} />
          ) : (
            <div className="px-4">
              <ClipList
                clips={items.map((item) => ({ id: item.id, name: item.file.name, icon: <FileMusicIcon />, meta: meta(item) }))}
                onMove={move}
                onRemove={remove}
              />
            </div>
          )}
        </div>
      </Canvas>
      <Panel aria-label={messages.tools["audio-merge"].name}>
        <MemoryWarning neededMb={Math.max(80, Math.round((totalBytes / 1048576) * 3))} />
        <div inert={working} className={cn("grid gap-5", working && "opacity-50")}>
          <PanelGroup label={t.format} labelId={`${id}-format`}>
            <SegmentedControl
              aria-labelledby={`${id}-format`}
              value={target}
              onValueChange={(next) => {
                discard();
                setTarget(next);
              }}
              options={targets.map((value) => ({ value, label: extensionLabel(value) }))}
            />
          </PanelGroup>
          <PanelGroup label={t.pause} labelId={`${id}-pause`}>
            <SegmentedControl
              aria-labelledby={`${id}-pause`}
              value={String(pause)}
              onValueChange={(next) => {
                discard();
                setPause(pauses.find((value) => String(value) === next) ?? 0);
              }}
              options={pauses.map((value) => ({
                value: String(value),
                label: value === 0 ? t.none : `${formatNumber(value, locale)} s`,
              }))}
            />
          </PanelGroup>
        </div>
        <PanelResult>
          <div ref={actions} className="grid gap-3">
            <Actions
              job={job}
              result={result}
              locale={locale}
              loading={loading}
              marked={marked}
              count={tracks.length}
              copy={plan.copy}
              onMerge={merge}
            />
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
