import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { VideoIcon } from "~/components/video-icon";
import { WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { canProcessVideo, convertMedia, inspectMedia, keepMedia, MediaError, problemOf, releaseMedia } from "~/lib/media/client";
import { enabledButton, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { videoThumbnail } from "~/lib/media/thumbnail";
import { codecLabel, extensionLabel, type MediaInfo, type MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { fitsInZip, zipBlobs } from "~/lib/zip";
import { convertPlan, type Target, targets, type VideoStep } from "./logic";
import { useLinkedOption } from "~/lib/tool-options";

type Result = { target: Target; file: Blob; step: VideoStep; audioDropped: boolean };
type Item = {
  id: string;
  file: File;
  info?: MediaInfo;
  thumbnail?: Blob | null;
  state: "waiting" | "working" | "done" | "failed";
  progress: number | null;
  result?: Result;
  problem?: MediaProblem;
};
type Done = Item & { result: Result };

function VideoRow({ item, meta, children }: { item: Item; meta: ReactNode; children: ReactNode }) {
  const preview = useObjectUrl(item.thumbnail ?? null);
  return (
    <FileRow preview={preview ?? undefined} icon={<VideoIcon />} name={item.file.name} meta={meta}>
      {children}
    </FileRow>
  );
}

export default function VideoConvert({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["video-convert"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useLinkedOption("video-convert", "format", "mp4");
  const [zipping, setZipping] = useState(false);
  const store = useRef<Item[]>([]);
  const chosen = useRef(target);
  const job = useRef<{ id: string; abort: AbortController } | null>(null);
  const alive = useRef(true);
  const empty = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }), [locale]);
  useRefocus(items.length, () => enabledButton(more));

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      job.current?.abort.abort();
      store.current.forEach((item) => releaseMedia(item.result?.file));
    };
  }, []);

  function commit(next: Item[]) {
    store.current = next;
    setItems(next);
  }

  function update(itemId: string, patch: Partial<Item>) {
    commit(store.current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  async function convert(item: Item, goal: Target, signal: AbortSignal) {
    update(item.id, { state: "working", progress: null, problem: undefined });
    try {
      const info = item.info ?? (await inspectMedia(item.file, { signal }));
      if (item.thumbnail === undefined) {
        const thumbnail = await videoThumbnail(item.file, info, signal).catch(() => null);
        if (signal.aborted) return;
        update(item.id, { info, thumbnail });
      }
      const plan = convertPlan(info, goal, canProcessVideo());
      if ("problem" in plan) throw new MediaError(plan.problem);
      const output = await convertMedia(item.file, plan.recipe, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) update(item.id, { progress });
        },
      });
      if (signal.aborted) {
        releaseMedia(output.file);
        return;
      }
      update(item.id, { info, state: "done", result: { target: goal, file: output.file, step: plan.video, audioDropped: output.audioDropped } });
    } catch (error) {
      if (!signal.aborted) update(item.id, { state: "failed", problem: problemOf(error) });
    }
  }

  async function drain() {
    while (alive.current) {
      let item: Item | undefined;
      for (const candidate of store.current) {
        if (candidate.state === "waiting") {
          item = candidate;
          break;
        }
      }
      if (!item) break;
      const abort = new AbortController();
      job.current = { id: item.id, abort };
      await convert(item, chosen.current, abort.signal);
      job.current = null;
    }
  }

  function kick() {
    if (!job.current) void drain();
  }

  function add(files: File[]) {
    const added = files.map((file): Item => ({ id: crypto.randomUUID(), file, state: "waiting", progress: null }));
    commit([...store.current, ...added]);
    kick();
  }

  function remove(item: Item) {
    if (job.current?.id === item.id) job.current.abort.abort();
    releaseMedia(item.result?.file);
    const index = items.findIndex((other) => other.id === item.id);
    commit(store.current.filter((other) => other.id !== item.id));
    requestAnimationFrame(() => {
      const rows = list.current?.querySelectorAll("li") ?? [];
      const buttons = rows[Math.min(index, rows.length - 1)]?.querySelectorAll("button");
      (buttons?.[buttons.length - 1] ?? empty.current?.querySelector("button"))?.focus();
    });
  }

  function changeTarget(next: Target) {
    if (next === target) return;
    job.current?.abort.abort();
    store.current.forEach((item) => releaseMedia(item.result?.file));
    commit(store.current.map((item) => ({ ...item, state: "waiting", progress: null, result: undefined, problem: undefined })));
    chosen.current = next;
    setTarget(next);
    kick();
  }

  const done = items.filter((item): item is Done => item.state === "done" && item.result !== undefined);
  const busy = items.some((item) => item.state === "waiting" || item.state === "working");
  const nameOf = (item: Done) => outputName(item.file.name, item.result.target, t.suffix);
  const bytes = (value: number) => formatBytes(value, locale);

  async function downloadAll() {
    if (done.length === 1 || !fitsInZip(done.map((item) => item.result.file.size))) {
      done.forEach((item) => saveBlob(item.result.file, nameOf(item)));
      return;
    }
    setZipping(true);
    try {
      await afterPaint();
      saveBlob(await zipBlobs(done.map((item) => ({ name: nameOf(item), blob: item.result.file }))), t.zipName);
    } finally {
      setZipping(false);
    }
  }

  function meta(item: Item) {
    const size = bytes(item.file.size);
    if (item.state === "failed") {
      return <span className="text-destructive">{mediaProblem(messages.mediaProblems, item.problem ?? "failed", "video")}</span>;
    }
    if (item.state === "waiting") return `${size} · ${t.waiting}`;
    if (item.state === "working" || !item.result) {
      return (
        <span className="flex h-5 items-center gap-2.5">
          <Progress
            value={item.progress === null ? null : Math.round(item.progress * 100)}
            aria-label={`${t.working} ${item.file.name}`}
            className="w-full max-w-36 gap-0"
          />
          {item.progress !== null && <span>{percent.format(item.progress)}</span>}
        </span>
      );
    }
    const { result } = item;
    const codec = codecLabel(item.info?.video?.codec ?? null) ?? "";
    const notes = [
      result.step === "copy" ? t.copied : result.step === "keep" ? t.kept(codec) : null,
      result.audioDropped ? messages.mediaProblems.audioDropped : null,
    ].filter((note) => note !== null);
    return (
      <>
        {`${extensionLabel(result.target)} · ${bytes(result.file.size)}`}
        {notes.map((note) => (
          <span key={note} className="block">
            {note}
          </span>
        ))}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <div ref={empty} className="w-full">
          <FileDrop lang={lang} kind="video" multiple onFiles={add} />
        </div>
      </WorkspaceEmpty>
    );
  }

  const total = done.reduce((sum, item) => sum + item.result.file.size, 0);
  const totalInput = items.reduce((sum, item) => sum + item.file.size, 0);
  const outputs = items.filter((item) => item.state !== "failed").length;
  const finished = done.length;
  const working = items.find((item) => item.state === "working");
  const overall = outputs > 0 ? (finished + (working?.progress ?? 0)) / outputs : 0;

  return (
    <Workspace>
      <Canvas aria-label={items[0]?.file.name}>
        <CanvasBar
          title={items.length === 1 ? items[0].file.name : `${items.length} · ${extensionLabel(target)}`}
          meta={bytes(totalInput)}
        >
          <div ref={more}>
            <FileDrop lang={lang} kind="video" multiple compact onFiles={add} />
          </div>
        </CanvasBar>
        <div ref={list} className="rounded-xl bg-card px-4 shadow-raise ring-1 ring-border @2xl/main:min-h-(--stage-h)">
          <FileList>
            {items.map((item) => {
              const result = item.state === "done" ? item.result : undefined;
              return (
                <VideoRow key={item.id} item={item} meta={meta(item)}>
                  {result && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t.download}: ${item.file.name}`}
                      onClick={() => saveBlob(result.file, nameOf({ ...item, result }))}
                    >
                      <DownloadIcon />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                    <XIcon />
                  </Button>
                </VideoRow>
              );
            })}
          </FileList>
        </div>
      </Canvas>
      <Panel aria-label={messages.tools["video-convert"].name}>
        <MemoryWarning neededMb={Math.max(120, Math.round((totalInput / 1048576) * 3))} />
        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={target}
            onValueChange={changeTarget}
            options={targets.map((value) => ({ value, label: extensionLabel(value) }))}
          />
        </PanelGroup>
        <PanelResult>
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {!busy && done.length > 0 ? t.done(done.length, bytes(total)) : ""}
          </p>
          {busy ? (
            <WorkingButton label={t.working} value={overall > 0 ? overall : null} />
          ) : zipping ? (
            <WorkingButton label={t.zipping} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={done.length === 0} onClick={() => void downloadAll()}>
              <DownloadIcon />
              {outputs > 1 ? t.downloadAll : t.download}
            </MainButton>
          )}
          {!busy && done.length > 0 && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map((item) => keepMedia(item.result.file, nameOf(item)))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
