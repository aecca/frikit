export const containers = {
  mp4: { extension: "mp4", mimeType: "video/mp4", video: true },
  mov: { extension: "mov", mimeType: "video/quicktime", video: true },
  webm: { extension: "webm", mimeType: "video/webm", video: true },
  mkv: { extension: "mkv", mimeType: "video/x-matroska", video: true },
  mp3: { extension: "mp3", mimeType: "audio/mpeg", video: false },
  m4a: { extension: "m4a", mimeType: "audio/mp4", video: false },
  wav: { extension: "wav", mimeType: "audio/wav", video: false },
  ogg: { extension: "ogg", mimeType: "audio/ogg", video: false },
  flac: { extension: "flac", mimeType: "audio/flac", video: false },
  aac: { extension: "aac", mimeType: "audio/aac", video: false },
} as const;

export type Container = keyof typeof containers;

export type MediaProblem =
  | "browser"
  | "unreadable"
  | "no-video"
  | "no-audio"
  | "video-codec"
  | "audio-codec"
  | "cannot-encode"
  | "no-space"
  | "offline"
  | "failed";

export type VideoInfo = {
  codec: string | null;
  width: number;
  height: number;
  rotation: number;
  frameRate: number | null;
  bitrate: number | null;
  hdr: boolean;
  canDecode: boolean;
};

export type AudioInfo = {
  codec: string | null;
  sampleRate: number;
  channels: number;
  bitrate: number | null;
  canDecode: boolean;
};

export type MediaInfo = {
  format: string;
  container: Container | null;
  duration: number;
  size: number;
  video: VideoInfo | null;
  audio: AudioInfo | null;
};

export type VideoMedia = MediaInfo & { video: VideoInfo };

export type SubtitleCue = { start: number; end: number; text: string };

export type VideoRecipe = {
  codec?: "avc" | "hevc" | "vp9" | "av1";
  width?: number;
  height?: number;
  frameRate?: number;
  bitrate?: number;
  quality?: "very-low" | "low" | "medium" | "high" | "very-high";
  subtitles?: SubtitleCue[];
};

export type AudioRecipe = {
  codec?: "aac" | "mp3" | "opus" | "vorbis" | "flac" | "pcm-s16";
  bitrate?: number;
  channels?: number;
  sampleRate?: number;
  fadeIn?: number;
  fadeOut?: number;
};

export type Recipe = {
  container: Container;
  video?: VideoRecipe | false;
  audio?: AudioRecipe | false;
  trim?: { start: number; end: number };
  exact?: boolean;
  copyOnly?: boolean;
};

export type JoinVideo = {
  codec: "avc" | "hevc" | "vp9" | "av1";
  width: number;
  height: number;
  bitrate: number;
  frameRate?: number;
};

export type JoinAudio = {
  codec: "aac" | "mp3" | "opus" | "pcm-s16";
  bitrate?: number;
};

export type JoinRecipe = {
  container: Container;
  video?: JoinVideo | "copy" | false;
  audio?: JoinAudio | "copy" | false;
  gap?: number;
};

export type MediaSignature = { video: string | null; audio: string | null };

export type Joined = { file: Blob; duration: number };

export type GifSettings = {
  start: number;
  end: number;
  width: number;
  fps: number;
  quality: number;
};

export type Converted = { file: Blob; audioDropped: boolean };

const codecLabels: Record<string, string> = {
  avc: "H.264",
  hevc: "H.265",
  vp8: "VP8",
  vp9: "VP9",
  av1: "AV1",
  prores: "ProRes",
  aac: "AAC",
  opus: "Opus",
  mp3: "MP3",
  vorbis: "Vorbis",
  flac: "FLAC",
  ac3: "AC-3",
  eac3: "E-AC-3",
  dts: "DTS",
  truehd: "TrueHD",
  ulaw: "μ-law",
  alaw: "A-law",
};

export function codecLabel(codec: string | null) {
  if (!codec) return null;
  if (codec.startsWith("pcm-")) return "PCM";
  return codecLabels[codec] ?? codec.toUpperCase();
}

export function extensionLabel(extension: string) {
  return extension === "webm" || extension === "weba" ? "WebM" : extension.toUpperCase();
}

export function evenSize(value: number) {
  return Math.max(2, Math.round(value / 2) * 2);
}

export function fadeGain(time: number, length: number, fadeIn: number, fadeOut: number) {
  let gain = 1;
  if (fadeIn > 0 && time < fadeIn) gain = Math.max(0, time / fadeIn);
  if (fadeOut > 0 && time > length - fadeOut) gain = Math.min(gain, Math.max(0, (length - time) / fadeOut));
  return gain >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * gain);
}

export function findActiveSubtitle(cues: SubtitleCue[], time: number): string | null {
  for (const cue of cues) {
    if (time >= cue.start && time <= cue.end) {
      const clean = cue.text.trim();
      if (clean) return clean;
    }
  }
  return null;
}
