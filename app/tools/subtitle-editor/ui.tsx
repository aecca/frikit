import { cn } from "cn";
import { memo, type SyntheticEvent, useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { ClockIcon, DownloadIcon, FileUpIcon, FileVideoCameraIcon, PlayIcon, PlusIcon, ReplaceIcon, Trash2Icon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { fileAccept, isKind } from "~/lib/file-kinds";
import { baseName } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import {
  activeCues,
  decodeSubtitles,
  formatPlainText,
  formatSrt,
  formatTimestampMs,
  formatVtt,
  parseSubtitles,
  parseTimeInput,
  replaceSubtitleText,
  shiftSubtitles,
  type SubtitleCue,
  type SubtitleDoc,
} from "./logic";

type Texts = ReturnType<typeof useMessages>["tools"]["subtitle-editor"]["ui"];

type Edge = "start" | "end";

type Actions = {
  change: (id: string, patch: Partial<SubtitleCue>) => void;
  remove: (id: string) => void;
  seek: (ms: number) => void;
  mark: (cue: SubtitleCue, edge: Edge) => string | null;
};

const subtitleAccept = ".srt,.vtt,text/vtt,application/x-subrip,text/plain";

const mediaAccept = `${fileAccept.video},${fileAccept.audio}`;

function isSubtitle(file: File) {
  return /\.(srt|vtt)$/i.test(file.name) || file.type === "text/vtt" || file.type === "application/x-subrip";
}

function timeProblem(t: Texts, cue: SubtitleCue, edge: Edge, ms: number) {
  if (edge === "end" && ms <= cue.startMs) return t.endBeforeStart;
  return null;
}

function retime(cue: SubtitleCue, edge: Edge, ms: number): Partial<SubtitleCue> {
  if (edge === "end") return { endMs: ms };
  return { startMs: ms, endMs: ms < cue.endMs ? cue.endMs : ms + Math.max(1000, cue.endMs - cue.startMs) };
}

function applySettings(target: VTTCue, settings: string | undefined) {
  if (!settings) return;
  for (const part of settings.split(/\s+/)) {
    const [name, raw = ""] = part.split(":");
    const [value, alignment] = raw.split(",");
    try {
      if (name === "align") target.align = value as AlignSetting;
      if (name === "vertical") target.vertical = value as DirectionSetting;
      if (name === "size") target.size = Number.parseFloat(value);
      if (name === "position") target.position = Number.parseFloat(value);
      if (name === "line") {
        target.snapToLines = !value.endsWith("%");
        target.line = Number.parseFloat(value);
        if (alignment) target.lineAlign = alignment as LineAlignSetting;
      }
    } catch {
      continue;
    }
  }
}

const CueRow = memo(function CueRow({
  t,
  cue,
  index,
  active,
  hasMedia,
  actions,
}: {
  t: Texts;
  cue: SubtitleCue;
  index: number;
  active: boolean;
  hasMedia: boolean;
  actions: Actions;
}) {
  const errorId = useId();
  const [drafts, setDrafts] = useState<Partial<Record<Edge, string>>>({});
  const [problem, setProblem] = useState<{ edge: Edge | null; text: string } | null>(null);
  const number = index + 1;

  function commit(edge: Edge) {
    const draft = drafts[edge];
    if (draft === undefined) return;
    const ms = parseTimeInput(draft);
    if (ms === null) {
      setProblem({ edge, text: t.badTime });
      return;
    }
    const issue = timeProblem(t, cue, edge, ms);
    if (issue) {
      setProblem({ edge, text: issue });
      return;
    }
    actions.change(cue.id, retime(cue, edge, ms));
    setDrafts((current) => ({ ...current, [edge]: undefined }));
    setProblem(null);
  }

  function field(edge: Edge) {
    const value = edge === "start" ? cue.startMs : cue.endMs;
    const invalid = problem?.edge === edge;
    return (
      <Input
        aria-label={edge === "start" ? t.start(number) : t.end(number)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        autoComplete="off"
        spellCheck={false}
        value={drafts[edge] ?? formatTimestampMs(value, ",")}
        onChange={(event) => {
          const text = event.target.value;
          setDrafts((current) => ({ ...current, [edge]: text }));
          if (problem?.edge === edge) setProblem(null);
        }}
        onFocus={(event) => event.target.select()}
        onBlur={() => commit(edge)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(edge);
          if (event.key === "Escape") {
            setDrafts((current) => ({ ...current, [edge]: undefined }));
            setProblem(null);
          }
        }}
        className="h-8 w-[6.75rem] px-2 font-mono text-xs sm:w-[8.5rem] sm:px-3 md:text-xs"
      />
    );
  }

  function mark(edge: Edge) {
    const issue = actions.mark(cue, edge);
    setDrafts((current) => ({ ...current, [edge]: undefined }));
    setProblem(issue ? { edge: null, text: issue } : null);
  }

  return (
    <div className={cn("grid gap-2 p-3 transition-colors", active && "bg-brand/8")}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {hasMedia ? (
            <Button variant="ghost" size="xs" className="font-mono" aria-label={t.goTo(number)} onClick={() => actions.seek(cue.startMs)}>
              <PlayIcon />#{number}
            </Button>
          ) : (
            <span className="font-mono text-xs font-semibold text-muted-foreground">#{number}</span>
          )}
          {field("start")}
          <span aria-hidden className="text-xs text-muted-foreground">
            →
          </span>
          {field("end")}
        </div>
        {hasMedia && (
          <div className="flex gap-1">
            <Button variant="outline" size="xs" aria-label={t.markStartOf(number)} onClick={() => mark("start")}>
              {t.markStart}
            </Button>
            <Button variant="outline" size="xs" aria-label={t.markEndOf(number)} onClick={() => mark("end")}>
              {t.markEnd}
            </Button>
          </div>
        )}
        <Button variant="ghost" size="icon-xs" aria-label={t.removeCue(number)} className="ml-auto" onClick={() => actions.remove(cue.id)}>
          <Trash2Icon className="size-3.5" />
        </Button>
      </div>
      {problem && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {problem.text}
        </p>
      )}
      <Textarea
        aria-label={t.text(number)}
        rows={2}
        value={cue.text}
        onChange={(event) => actions.change(cue.id, { text: event.target.value })}
        className="min-h-12 text-sm leading-snug"
      />
    </div>
  );
});

export default function SubtitleEditor({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["subtitle-editor"];
  const t = texts.ui;
  const fileInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const track = useRef<{ element: HTMLMediaElement; track: TextTrack; cues: Map<string, VTTCue> } | null>(null);
  const loads = useRef(0);
  const [fileName, setFileName] = useState(t.sampleName);
  const [doc, setDoc] = useState<SubtitleDoc>(() => parseSubtitles(t.sample));
  const [cues, setCues] = useState<SubtitleCue[]>(() => doc.cues);
  const [problem, setProblem] = useState<string | null>(null);
  const [media, setMedia] = useState<File | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [shiftMsText, setShiftMsText] = useState("500");
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const mediaUrl = useObjectUrl(media);

  const loadSubtitles = useEffectEvent(async (file: File) => {
    let parsed: SubtitleDoc;
    try {
      parsed = parseSubtitles(decodeSubtitles(new Uint8Array(await file.arrayBuffer())), `f${++loads.current}`);
    } catch {
      setProblem(t.unreadable);
      return;
    }
    if (parsed.cues.length === 0) {
      setProblem(t.noCues(file.name));
      return;
    }
    setProblem(null);
    setFileName(file.name);
    setDoc(parsed);
    setCues(parsed.cues);
  });

  const openMedia = useEffectEvent((file: File) => {
    setMediaFailed(false);
    setPlayhead(0);
    setMedia(file);
  });

  const receive = useEffectEvent((files: File[]) => {
    const subtitle = files.find(isSubtitle);
    const clip = files.find((file) => isKind(file, "video") || isKind(file, "audio"));
    if (subtitle) void loadSubtitles(subtitle);
    if (clip) openMedia(clip);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receive(handed);
  }, []);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element || !mediaUrl || typeof VTTCue === "undefined") return;
    if (track.current?.element !== element) {
      const created = element.addTextTrack("subtitles", t.trackLabel, lang);
      created.mode = "showing";
      track.current = { element, track: created, cues: new Map() };
    }
    const state = track.current;
    const seen = new Set<string>();
    for (const cue of cues) {
      seen.add(cue.id);
      const start = cue.startMs / 1000;
      const end = Math.max(cue.endMs, cue.startMs + 1) / 1000;
      const shown = state.cues.get(cue.id);
      if (shown && shown.startTime === start && shown.endTime === end && shown.text === cue.text) continue;
      if (shown) state.track.removeCue(shown);
      const made = new VTTCue(start, end, cue.text);
      applySettings(made, cue.settings);
      state.track.addCue(made);
      state.cues.set(cue.id, made);
    }
    for (const [id, shown] of state.cues) {
      if (seen.has(id)) continue;
      state.track.removeCue(shown);
      state.cues.delete(id);
    }
  }, [cues, mediaUrl, lang, t.trackLabel]);

  const change = useCallback((id: string, patch: Partial<SubtitleCue>) => {
    setCues((current) => current.map((cue) => (cue.id === id ? { ...cue, ...patch } : cue)));
  }, []);

  const remove = useCallback((id: string) => {
    setCues((current) => current.filter((cue) => cue.id !== id));
  }, []);

  const seek = useCallback((ms: number) => {
    const element = mediaRef.current;
    if (!element) return;
    element.currentTime = ms / 1000;
    setPlayhead(ms);
  }, []);

  const mark = useCallback(
    (cue: SubtitleCue, edge: Edge) => {
      const element = mediaRef.current;
      if (!element) return null;
      const ms = Math.round(element.currentTime * 1000);
      const issue = timeProblem(t, cue, edge, ms);
      if (issue) return issue;
      change(cue.id, retime(cue, edge, ms));
      return null;
    },
    [change, t],
  );

  const actions = useMemo<Actions>(() => ({ change, remove, seek, mark }), [change, remove, seek, mark]);

  function applyShift(sign: 1 | -1) {
    const delta = Math.abs(Number(shiftMsText) || 0) * sign;
    if (delta === 0) return;
    setCues((prev) => shiftSubtitles(prev, delta));
  }

  function addCue() {
    const element = mediaRef.current;
    if (media && element) {
      const startMs = Math.round(element.currentTime * 1000);
      const added = { id: crypto.randomUUID(), startMs, endMs: startMs + 2000, text: "" };
      setCues((prev) => {
        const at = prev.findIndex((cue) => cue.startMs > startMs);
        return at < 0 ? [...prev, added] : [...prev.slice(0, at), added, ...prev.slice(at)];
      });
      return;
    }
    const lastEnd = cues.at(-1)?.endMs ?? 0;
    setCues((prev) => [...prev, { id: crypto.randomUUID(), startMs: lastEnd + 300, endMs: lastEnd + 3300, text: "" }]);
  }

  function closeMedia() {
    mediaRef.current?.pause();
    track.current = null;
    setMedia(null);
    setMediaFailed(false);
    setPlayhead(0);
  }

  const stem = baseName(fileName) || t.fileStem;
  const shown = media ? activeCues(cues, playhead) : [];
  const shownIds = new Set(shown.map((cue) => cue.id));
  const audioOnly = media !== null && !isKind(media, "video");
  const mediaEvents = {
    onTimeUpdate: (event: SyntheticEvent<HTMLMediaElement>) => setPlayhead(Math.round(event.currentTarget.currentTime * 1000)),
    onSeeked: (event: SyntheticEvent<HTMLMediaElement>) => setPlayhead(Math.round(event.currentTarget.currentTime * 1000)),
    onError: () => setMediaFailed(true),
  };

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar
          title={fileName}
          meta={
            problem ? (
              <span role="alert" className="text-destructive">
                {problem}
              </span>
            ) : (
              t.cuesCount(cues.length)
            )
          }
        >
          <input
            ref={fileInput}
            type="file"
            accept={subtitleAccept}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void loadSubtitles(f);
            }}
          />
          <Button variant="outline" size="sm" onClick={addCue}>
            <PlusIcon />
            {t.addCue}
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
            <FileUpIcon />
            {t.openFile}
          </Button>
        </CanvasBar>

        <input
          ref={mediaInput}
          type="file"
          accept={mediaAccept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) openMedia(f);
          }}
        />
        <div className="flex flex-col gap-3 @2xl/main:h-[calc(var(--stage-h)-2rem)]">
          {media && mediaUrl ? (
            <div className="grid gap-2 rounded-xl border bg-card p-2">
              {mediaFailed ? (
                <p role="alert" className="px-2 py-6 text-center text-sm text-pretty text-destructive">
                  {t.mediaFailed}
                </p>
              ) : audioOnly ? (
                <audio
                  key={mediaUrl}
                  ref={(element) => {
                    mediaRef.current = element;
                  }}
                  src={mediaUrl}
                  controls
                  preload="metadata"
                  className="w-full"
                  {...mediaEvents}
                />
              ) : (
                <video
                  key={mediaUrl}
                  ref={(element) => {
                    mediaRef.current = element;
                  }}
                  src={mediaUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-[min(42dvh,24rem)] w-full rounded-lg bg-black"
                  {...mediaEvents}
                />
              )}
              {audioOnly && !mediaFailed && (
                <p aria-live="off" className="min-h-[3.25rem] rounded-lg bg-muted px-3 py-2 text-center text-sm whitespace-pre-line">
                  {shown.map((cue) => cue.text.replace(/<[^>]*>/g, "")).join("\n")}
                </p>
              )}
              <div className="flex items-center gap-2 px-1 text-xs">
                <FileVideoCameraIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{media.name}</span>
                <span className="font-mono tabular-nums">{formatTimestampMs(playhead, ",")}</span>
                <Button variant="ghost" size="icon-xs" aria-label={t.closeMedia} onClick={closeMedia}>
                  <XIcon />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3">
              <p className="min-w-0 flex-1 basis-56 text-sm text-pretty text-muted-foreground">{t.mediaHint}</p>
              <Button variant="outline" size="sm" onClick={() => mediaInput.current?.click()}>
                <FileVideoCameraIcon />
                {t.openMedia}
              </Button>
            </div>
          )}

          <div className="max-h-[min(68dvh,38rem)] min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:max-h-none">
            <div className="divide-y">
              {cues.map((cue, index) => (
                <CueRow key={cue.id} t={t} cue={cue} index={index} active={shownIds.has(cue.id)} hasMedia={media !== null && !mediaFailed} actions={actions} />
              ))}
            </div>
          </div>
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.shiftHeading}>
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 shrink-0 text-muted-foreground" />
            <Input
              type="number"
              aria-label={t.shiftAmount}
              value={shiftMsText}
              onChange={(e) => setShiftMsText(e.target.value)}
              className="h-8 font-mono text-xs"
            />
            <span className="text-xs text-muted-foreground">ms</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => applyShift(-1)}>
              − {t.earlier}
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyShift(1)}>
              + {t.later}
            </Button>
          </div>
        </PanelGroup>

        <PanelGroup label={t.replaceHeading}>
          <div className="grid gap-2">
            <Input
              aria-label={t.findPlaceholder}
              placeholder={t.findPlaceholder}
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              className="h-8 text-xs"
            />
            <Input
              aria-label={t.replacePlaceholder}
              placeholder={t.replacePlaceholder}
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              className="h-8 text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!findText}
              onClick={() => setCues((prev) => replaceSubtitleText(prev, findText, replaceText))}
            >
              <ReplaceIcon />
              {t.replaceAll}
            </Button>
          </div>
        </PanelGroup>

        <PanelResult>
          <MainButton
            size="lg"
            className="w-full"
            disabled={cues.length === 0}
            onClick={() => saveBlob(new Blob([`﻿${formatSrt(cues)}`], { type: "application/x-subrip;charset=utf-8" }), `${stem}.srt`)}
          >
            <DownloadIcon />
            {t.downloadSrt}
          </MainButton>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={cues.length === 0}
              onClick={() => saveBlob(new Blob([formatVtt(doc, cues)], { type: "text/vtt;charset=utf-8" }), `${stem}.vtt`)}
            >
              <DownloadIcon />
              WebVTT
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={cues.length === 0}
              onClick={() => saveBlob(new Blob([formatPlainText(cues)], { type: "text/plain;charset=utf-8" }), `${stem}.txt`)}
            >
              <DownloadIcon />
              TXT
            </Button>
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
