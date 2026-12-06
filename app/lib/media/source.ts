import { useEffect, useState } from "react";
import { inspectMedia, problemOf } from "./client";
import type { MediaInfo, MediaProblem, VideoMedia } from "./types";

export type SourceState<Info> =
  | { status: "loading" }
  | { status: "ready"; info: Info }
  | { status: "problem"; problem: MediaProblem };

type Settled<Info> = { file: File; state: SourceState<Info> };

function asVideo(info: MediaInfo): SourceState<VideoMedia> {
  if (!info.video) return { status: "problem", problem: "no-video" };
  if (!(info.duration > 0)) return { status: "problem", problem: "unreadable" };
  return { status: "ready", info: { ...info, video: info.video } };
}

function asAudio(info: MediaInfo): SourceState<MediaInfo> {
  if (!info.audio) return { status: "problem", problem: "no-audio" };
  if (!(info.duration > 0)) return { status: "problem", problem: "unreadable" };
  return { status: "ready", info };
}

function useSource<Info>(file: File, accept: (info: MediaInfo) => SourceState<Info>): SourceState<Info> {
  const [settled, setSettled] = useState<Settled<Info> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    inspectMedia(file, { signal: controller.signal }).then(
      (info) => {
        if (!controller.signal.aborted) setSettled({ file, state: accept(info) });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setSettled({ file, state: { status: "problem", problem: problemOf(error) } });
      },
    );
    return () => controller.abort();
  }, [file, accept]);

  return settled?.file === file ? settled.state : { status: "loading" };
}

export function useVideoSource(file: File) {
  return useSource(file, asVideo);
}

export function useAudioSource(file: File) {
  return useSource(file, asAudio);
}
