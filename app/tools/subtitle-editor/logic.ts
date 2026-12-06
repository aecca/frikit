export type SubtitleCue = {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
};

export const sampleSrt = `1
00:00:01,000 --> 00:00:04,200
Bienvenidos a este video demostrativo.

2
00:00:04,600 --> 00:00:08,500
Aquí puedes corregir tiempos, texto o desfase
y exportar a SRT, WebVTT o texto plano.

3
00:00:09,000 --> 00:00:12,400
Todo funciona localmente sin subir archivos.`;

export function parseTimestampMs(raw: string): number {
  const m = /(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/.exec(raw.trim());
  if (!m) return 0;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return ((h * 60 + min) * 60 + s) * 1000 + ms;
}

export function formatTimestampMs(ms: number, sep: "," | "." = ","): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1000);
  const rem = safe % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(rem).padStart(3, "0")}`;
}

export function parseSubtitles(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let seq = 0;

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim() !== "");
    if (lines.length === 0) continue;
    if (/^WEBVTT/i.test(lines[0]) || /^NOTE\b/i.test(lines[0])) continue;

    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx < 0) continue;
    const [startRaw, endRaw] = lines[arrowIdx].split("-->").map((s) => s.trim().split(/\s+/)[0]);
    const startMs = parseTimestampMs(startRaw);
    const endMs = Math.max(startMs + 100, parseTimestampMs(endRaw));
    const text = lines.slice(arrowIdx + 1).join("\n").trim();
    if (!text) continue;
    seq += 1;
    cues.push({ id: `cue-${seq}`, startMs, endMs, text });
  }
  return cues;
}

export function shiftSubtitles(cues: SubtitleCue[], deltaMs: number): SubtitleCue[] {
  return cues.map((cue) => {
    const startMs = Math.max(0, cue.startMs + deltaMs);
    const duration = Math.max(100, cue.endMs - cue.startMs);
    return { ...cue, startMs, endMs: startMs + duration };
  });
}

export function replaceSubtitleText(cues: SubtitleCue[], search: string, replacement: string): SubtitleCue[] {
  if (!search) return cues;
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, "gi");
  return cues.map((c) => ({ ...c, text: c.text.replace(re, replacement) }));
}

export function formatSrt(cues: SubtitleCue[]): string {
  return (
    cues
      .map((c, i) => `${i + 1}\n${formatTimestampMs(c.startMs, ",")} --> ${formatTimestampMs(c.endMs, ",")}\n${c.text.trim()}`)
      .join("\n\n") + "\n"
  );
}

export function formatVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map((c) => `${formatTimestampMs(c.startMs, ".")} --> ${formatTimestampMs(c.endMs, ".")}\n${c.text.trim()}`)
    .join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

export function formatPlainText(cues: SubtitleCue[]): string {
  return cues.map((c) => c.text.trim()).filter(Boolean).join("\n\n");
}
