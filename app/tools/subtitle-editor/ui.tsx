import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ClockIcon, DownloadIcon, FileUpIcon, PlusIcon, ReplaceIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import {
  formatPlainText,
  formatSrt,
  formatTimestampMs,
  formatVtt,
  parseSubtitles,
  parseTimestampMs,
  replaceSubtitleText,
  sampleSrt,
  shiftSubtitles,
  type SubtitleCue,
} from "./logic";

export default function SubtitleEditor({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["subtitle-editor"];
  const t = texts.ui;
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("ejemplo.srt");
  const [cues, setCues] = useState<SubtitleCue[]>(() => parseSubtitles(sampleSrt));
  const [shiftMsText, setShiftMsText] = useState("500");
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");

  const loadFile = useEffectEvent(async (file: File) => {
    const content = await file.text();
    const parsed = parseSubtitles(content);
    setFileName(file.name);
    if (parsed.length > 0) setCues(parsed);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void loadFile(handed);
  }, []);

  function applyShift(sign: 1 | -1) {
    const delta = Math.abs(Number(shiftMsText) || 0) * sign;
    if (delta === 0) return;
    setCues((prev) => shiftSubtitles(prev, delta));
  }

  function addCue() {
    const lastEnd = cues.at(-1)?.endMs ?? 0;
    setCues((prev) => [
      ...prev,
      { id: crypto.randomUUID(), startMs: lastEnd + 300, endMs: lastEnd + 3300, text: "" },
    ]);
  }

  const stem = baseName(fileName) || "subtitulos";

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar title={fileName} meta={t.cuesCount(cues.length)}>
          <input
            ref={fileInput}
            type="file"
            accept=".srt,.vtt,text/vtt,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void loadFile(f);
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

        <div className="grid max-h-[min(68dvh,38rem)] gap-2.5 overflow-y-auto pr-1">
          {cues.map((cue, idx) => (
            <div key={cue.id} className="grid gap-2 rounded-xl border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-muted-foreground">#{idx + 1}</span>
                <Input
                  aria-label={`Inicio ${idx + 1}`}
                  defaultValue={formatTimestampMs(cue.startMs, ",")}
                  key={`${cue.id}-s-${cue.startMs}`}
                  onBlur={(e) => {
                    const next = parseTimestampMs(e.target.value);
                    setCues((prev) => prev.map((c) => (c.id === cue.id ? { ...c, startMs: next, endMs: Math.max(next + 100, c.endMs) } : c)));
                  }}
                  className="h-7 w-36 font-mono text-xs"
                />
                <span className="text-xs text-muted-foreground">→</span>
                <Input
                  aria-label={`Fin ${idx + 1}`}
                  defaultValue={formatTimestampMs(cue.endMs, ",")}
                  key={`${cue.id}-e-${cue.endMs}`}
                  onBlur={(e) => {
                    const next = parseTimestampMs(e.target.value);
                    setCues((prev) => prev.map((c) => (c.id === cue.id ? { ...c, endMs: Math.max(c.startMs + 100, next) } : c)));
                  }}
                  className="h-7 w-36 font-mono text-xs"
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t.removeCue}
                  className="ml-auto"
                  onClick={() => setCues((prev) => prev.filter((c) => c.id !== cue.id))}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              </div>
              <Textarea
                rows={2}
                value={cue.text}
                onChange={(e) => setCues((prev) => prev.map((c) => (c.id === cue.id ? { ...c, text: e.target.value } : c)))}
                className="min-h-12 text-sm leading-snug"
              />
            </div>
          ))}
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.shiftHeading}>
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 shrink-0 text-muted-foreground" />
            <Input
              type="number"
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
            <Input placeholder={t.findPlaceholder} value={findText} onChange={(e) => setFindText(e.target.value)} className="h-8 text-xs" />
            <Input placeholder={t.replacePlaceholder} value={replaceText} onChange={(e) => setReplaceText(e.target.value)} className="h-8 text-xs" />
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
            onClick={() => saveBlob(new Blob([formatSrt(cues)], { type: "text/plain;charset=utf-8" }), `${stem}.srt`)}
          >
            <DownloadIcon />
            {t.downloadSrt}
          </MainButton>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={cues.length === 0}
              onClick={() => saveBlob(new Blob([formatVtt(cues)], { type: "text/vtt;charset=utf-8" }), `${stem}.vtt`)}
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
