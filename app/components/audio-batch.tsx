import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileMusicIcon, FileVideoCameraIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { bitrateOf, id3Size, levels, planConversion, type Settings, settingsKey, targets } from "~/lib/media/audio-conversion";
import { convertMedia, inspectMedia, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import { extensionLabel, type MediaInfo, type MediaProblem } from "~/lib/media/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { zipBlobs } from "~/lib/zip";
import { useLinkedObject } from "~/lib/tool-options";

type Kind = "video" | "audio";
type Converted = { key: string; blob: Blob; kept: boolean; copied: boolean };
type Failed = { key: string; problem: MediaProblem };
type Item = { id: string; file: File; info?: MediaInfo; tagSize?: number; problem?: MediaProblem; result?: Converted | Failed };
type Done = Item & { result: Converted };
type Job = { id: string; key: string; controller: AbortController };

async function readTagSize(file: File) {
  return id3Size(new Uint8Array(await file.slice(0, 10).arrayBuffer()));
}

function release(result: Item["result"]) {
  if (result && "blob" in result) releaseMedia(result.blob);
}

const startSettings: Settings = { target: "mp3", level: "high" };

export function AudioBatch({ lang, kind }: { lang: Lang; kind: Kind }) {
  const messages = useMessages();
  const t = messages.components.audioBatch;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useLinkedObject(kind === "audio" ? "audio-convert" : "video-to-mp3", startSettings, { format: "target", level: "level" });
  const [progress, setProgress] = useState<{ id: string; value: number | null } | null>(null);
  const [zipping, setZipping] = useState(false);
  const store = useRef<Item[]>([]);
  const chosen = useRef(settings);
  const job = useRef<Job | null>(null);
  const alive = useRef(true);
  const root = useRef<HTMLDivElement>(null);
  const key = settingsKey(settings);
  const mono = items.length > 0 && items.every((item) => item.info?.audio?.channels === 1);
  const bitrate = bitrateOf(settings, mono ? 1 : 2);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent" }), [locale]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      job.current?.controller.abort();
      store.current.forEach((item) => release(item.result));
    };
  }, []);

  function commit(next: Item[]) {
    store.current = next;
    setItems(next);
  }

  function update(itemId: string, patch: Partial<Item>) {
    commit(store.current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function settle(itemId: string, result: Converted | Failed) {
    const previous = store.current.find((item) => item.id === itemId)?.result;
    if (previous && previous !== result) release(previous);
    update(itemId, { result });
  }

  async function convert(item: Item, settings: Settings, key: string, signal: AbortSignal) {
    let { info, tagSize } = item;
    if (!info) {
      try {
        [info, tagSize] = await Promise.all([inspectMedia(item.file, { signal }), readTagSize(item.file)]);
      } catch (error) {
        if (!signal.aborted) update(item.id, { problem: problemOf(error) });
        return;
      }
      update(item.id, { info, tagSize });
    }
    const plan = planConversion(info, settings, tagSize);
    if (plan.action === "fail") {
      update(item.id, { problem: plan.problem });
      return;
    }
    if (plan.action === "keep") {
      settle(item.id, { key, blob: item.file, kept: true, copied: false });
      return;
    }
    try {
      const converted = await convertMedia(item.file, plan.recipe, {
        signal,
        onProgress: (value) => {
          if (!signal.aborted) setProgress({ id: item.id, value });
        },
      });
      if (signal.aborted || !store.current.some((other) => other.id === item.id)) {
        releaseMedia(converted.file);
        return;
      }
      settle(item.id, { key, blob: converted.file, kept: false, copied: plan.action === "copy" });
    } catch (error) {
      if (!signal.aborted) settle(item.id, { key, problem: problemOf(error) });
    }
  }

  async function drain() {
    while (alive.current) {
      const settings = chosen.current;
      const key = settingsKey(settings);
      const item = store.current.find((candidate) => !candidate.problem && candidate.result?.key !== key);
      if (!item) break;
      const controller = new AbortController();
      job.current = { id: item.id, key, controller };
      setProgress({ id: item.id, value: 0 });
      await convert(item, settings, key, controller.signal);
      job.current = null;
    }
    setProgress(null);
  }

  function kick() {
    if (!job.current) void drain();
  }

  function add(files: File[]) {
    commit([...store.current, ...files.map((file) => ({ id: crypto.randomUUID(), file }))]);
    kick();
  }

  function remove(itemId: string) {
    const index = store.current.findIndex((item) => item.id === itemId);
    if (job.current?.id === itemId) job.current.controller.abort();
    release(store.current[index]?.result);
    flushSync(() => commit(store.current.filter((item) => item.id !== itemId)));
    const buttons = root.current?.querySelectorAll<HTMLElement>("[data-remove]");
    const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : root.current?.querySelector("button");
    next?.focus();
  }

  function choose(next: Settings) {
    chosen.current = next;
    setSettings(next);
    if (job.current && job.current.key !== settingsKey(next)) job.current.controller.abort();
    kick();
  }

  function problemText(problem: MediaProblem) {
    if (problem !== "browser") return mediaProblem(messages.mediaProblems, problem, kind);
    return kind === "audio" ? t.unsupported : mediaProblem(messages.mediaProblems, "audio-codec", kind);
  }

  function nameOf(item: Done) {
    return outputName(item.file.name, settings.target, item.result.kept ? "" : t.suffix);
  }

  const done = items.filter((item): item is Done => item.result?.key === key && "blob" in item.result);
  const busy = items.some((item) => !item.problem && item.result?.key !== key);
  const expected = items.filter((item) => !item.problem && !(item.result?.key === key && "problem" in item.result)).length;
  const blocked = items.some((item) => item.result?.key === key && "problem" in item.result && item.result.problem === "browser");
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.result.blob.size, 0);

  function meta(item: Item) {
    if (item.problem) return <span className="text-destructive">{problemText(item.problem)}</span>;
    const result = item.result?.key === key ? item.result : undefined;
    if (!result) {
      if (progress?.id !== item.id) return t.waiting;
      return (
        <span className="flex h-5 items-center gap-2.5">
          <Progress
            value={progress.value === null ? null : Math.round(progress.value * 100)}
            aria-label={t.converting(item.file.name)}
            className="w-full max-w-36 gap-0"
          />
          {progress.value !== null && <span>{percent.format(progress.value)}</span>}
        </span>
      );
    }
    if ("problem" in result) return <span className="text-destructive">{problemText(result.problem)}</span>;
    const note = result.kept ? t.kept(extensionLabel(settings.target)) : result.copied ? t.copied : null;
    const duration = item.info ? formatTime(item.info.duration, locale) : null;
    const size =
      result.kept || kind === "video"
        ? formatBytes(result.blob.size, locale)
        : `${formatBytes(item.file.size, locale)} → ${formatBytes(result.blob.size, locale)}`;
    return [note, duration, size].filter(Boolean).join(" · ");
  }

  async function downloadAll() {
    const files = done.map((item) => ({ name: nameOf(item), blob: item.result.blob }));
    if (files.length === 1) {
      saveBlob(files[0].blob, files[0].name);
      return;
    }
    setZipping(true);
    try {
      await afterPaint();
      saveBlob(await zipBlobs(files), t.zipName[kind]);
    } finally {
      setZipping(false);
    }
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <div ref={root} className="w-full">
          <FileDrop lang={lang} kind={kind} multiple onFiles={add} />
        </div>
      </WorkspaceEmpty>
    );
  }

  const totalInputBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  const queued = items.filter((item) => !item.problem);
  const settled = queued.filter((item) => item.result?.key === key).length;
  const current = progress ? items.find((item) => item.id === progress.id) : undefined;
  const overall = queued.length > 0 ? (settled + (progress?.value ?? 0)) / queued.length : 0;

  return (
    <Workspace>
      <Canvas aria-label={items[0]?.file.name}>
        <CanvasBar
          title={items.length === 1 ? items[0].file.name : `${items.length} · ${extensionLabel(settings.target)}`}
          meta={formatBytes(totalInputBytes, locale)}
        >
          <FileDrop lang={lang} kind={kind} multiple compact onFiles={add} />
        </CanvasBar>
        <div ref={root} className="flex flex-col gap-3 @2xl/main:min-h-(--stage-h)">
          <div className="flex-1 rounded-xl bg-card px-4 shadow-raise ring-1 ring-border">
            <FileList>
              {items.map((item) => {
                const result = item.result?.key === key && "blob" in item.result ? item.result : undefined;
                return (
                  <FileRow
                    key={item.id}
                    icon={kind === "video" ? <FileVideoCameraIcon /> : <FileMusicIcon />}
                    name={item.file.name}
                    meta={meta(item)}
                  >
                    {result && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t.download}: ${item.file.name}`}
                        onClick={() => saveBlob(result.blob, nameOf({ ...item, result }))}
                      >
                        <DownloadIcon />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      data-remove
                      aria-label={`${t.remove}: ${item.file.name}`}
                      onClick={() => remove(item.id)}
                    >
                      <XIcon />
                    </Button>
                  </FileRow>
                );
              })}
            </FileList>
          </div>
          {blocked && (
            <p className="text-sm text-pretty text-muted-foreground">
              {kind === "audio" ? t.onlyWav : mediaProblem(messages.mediaProblems, "browser", "audio")}
            </p>
          )}
        </div>
      </Canvas>
      <Panel aria-label={t.format}>
        <MemoryWarning neededMb={Math.max(80, Math.round((totalInputBytes / 1048576) * 3))} />
        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={settings.target}
            onValueChange={(target) => choose({ ...settings, target })}
            options={targets.map((target) => ({ value: target, label: extensionLabel(target) }))}
          />
        </PanelGroup>
        {bitrate !== null && (
          <PanelGroup
            label={t.quality}
            labelId={`${id}-quality`}
            value={`${formatNumber(bitrate / 1000, locale)} kbps`}
          >
            <SegmentedControl
              aria-labelledby={`${id}-quality`}
              value={settings.level}
              onValueChange={(level) => choose({ ...settings, level })}
              options={levels.map((level) => ({ value: level, label: t.levels[level] }))}
            />
          </PanelGroup>
        )}
        <PanelResult>
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {!busy && done.length > 0
              ? t.weight(
                  done.length,
                  kind === "video" ? formatBytes(after, locale) : `${formatBytes(before, locale)} → ${formatBytes(after, locale)}`,
                )
              : null}
          </p>
          {busy ? (
            <WorkingButton label={current ? t.converting(current.file.name) : t.waiting} value={overall > 0 ? overall : null} />
          ) : zipping ? (
            <WorkingButton label={t.zipping} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={done.length === 0} onClick={() => void downloadAll()}>
              <DownloadIcon />
              {expected > 1 ? t.downloadAll : t.download}
            </MainButton>
          )}
          {!busy && done.length > 0 && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map((item) => keepMedia(item.result.blob, nameOf(item)))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
