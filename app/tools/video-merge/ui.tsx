import { useEffect, useId, useRef, useState } from "react";
import { ClipList } from "~/components/clip-list";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { VideoIcon } from "~/components/video-icon";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { canProcessAudio, canProcessVideo, inspectMedia, keepMedia, MediaError, problemOf, readSignature } from "~/lib/media/client";
import { enabledButton, useJoin, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { videoThumbnail } from "~/lib/media/thumbnail";
import type { MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { type Clip, mergePlan, sizeChoices, sizeKey, totalDuration } from "./logic";

type Item = { id: string; file: File; clip?: Clip; preview?: Blob | null; problem?: MediaProblem };

type Join = ReturnType<typeof useJoin>;

const capability = () => `${canProcessVideo()}:${canProcessAudio()}`;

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
  const t = messages.tools["video-merge"].ui;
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
  const hint = loading ? null : marked ? t.removeBad : count < 2 ? t.needTwo : copy ? t.copy : t.encode;
  return (
    <>
      {job.status === "failed" ? (
        <p role="alert" className="text-sm text-pretty text-destructive">
          {mediaProblem(messages.mediaProblems, job.problem, "video")}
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

export default function VideoMerge({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["video-merge"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const capable = useBrowserValue(capability, "true:true");
  const [items, setItems] = useState<Item[]>([]);
  const [size, setSize] = useState<Size | null>(null);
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
      if (!info.video) throw new MediaError("no-video");
      if (!(info.duration > 0)) throw new MediaError("unreadable");
      const signature = await readSignature(item.file, { signal });
      update(item.id, { clip: { info: { ...info, video: info.video }, signature } });
      const preview = await videoThumbnail(item.file, info, signal).catch(() => null);
      if (preview) update(item.id, { preview });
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

  const ready = items.flatMap((item) => (item.clip ? [{ item, clip: item.clip }] : []));
  const clips = ready.map((entry) => entry.clip);
  const [video, audio] = capable.split(":").map((value) => value === "true");
  const plan = mergePlan(clips, size, { video, audio });
  const blocked = new Map(plan.blocked.map((entry) => [ready[entry.index].item.id, entry.problem]));
  const loading = items.some((item) => !item.clip && !item.problem);
  const marked = items.some((item) => item.problem) || blocked.size > 0;
  const choices = sizeChoices(clips);
  const working = job.status === "working";

  function merge() {
    void join(
      ready.map((entry) => entry.item.file),
      plan.recipe,
      `${t.filename}.${plan.recipe.container}`,
    );
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="video" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  function meta(item: Item) {
    const problem = item.problem ?? blocked.get(item.id);
    if (problem) return <span className="text-destructive">{mediaProblem(messages.mediaProblems, problem, "video")}</span>;
    if (!item.clip) return t.reading;
    const { duration, video } = item.clip.info;
    return `${formatTime(duration, locale)} · ${video.width} × ${video.height} · ${formatBytes(item.file.size, locale)}`;
  }

  const dimensions = (value: Size) => `${value.width} × ${value.height}`;
  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  return (
    <Workspace>
      <Canvas aria-label={messages.tools["video-merge"].name}>
        <CanvasBar title={t.summary(items.length, formatTime(totalDuration(clips), locale))} meta={formatBytes(totalBytes, locale)}>
          <FileDrop lang={lang} kind="video" multiple compact onFiles={add} />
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
                clips={items.map((item) => ({
                  id: item.id,
                  name: item.file.name,
                  icon: <VideoIcon />,
                  preview: item.preview,
                  meta: meta(item),
                }))}
                onMove={move}
                onRemove={remove}
              />
            </div>
          )}
        </div>
      </Canvas>
      <Panel aria-label={messages.tools["video-merge"].name}>
        <MemoryWarning neededMb={Math.max(140, Math.round((totalBytes / 1048576) * 2.5))} />
        {plan.mode === "encode" && choices.length > 1 && !marked && (
          <PanelGroup label={t.size} labelId={`${id}-size`}>
            <Select
              items={choices.map((choice) => ({ value: sizeKey(choice), label: dimensions(choice) }))}
              value={sizeKey(plan.size)}
              onValueChange={(value: string | null) => {
                const next = choices.find((choice) => sizeKey(choice) === value);
                if (!next) return;
                discard();
                setSize(next);
              }}
            >
              <SelectTrigger id={`${id}-size`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {choices.map((choice) => (
                  <SelectItem key={sizeKey(choice)} value={sizeKey(choice)} label={dimensions(choice)}>
                    {dimensions(choice)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PanelGroup>
        )}
        <PanelResult>
          <div ref={actions} className="grid gap-3">
            <Actions
              job={job}
              result={result}
              locale={locale}
              loading={loading}
              marked={marked}
              count={clips.length}
              copy={plan.mode === "copy"}
              onMerge={merge}
            />
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
