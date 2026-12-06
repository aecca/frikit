import { useEffect, useState } from "react";
import { inspectMedia, problemOf } from "./client";
import type { MediaInfo, MediaProblem, VideoMedia } from "./types";

export type SourceState =
  | { status: "loading" }
  | { status: "ready"; info: VideoMedia }
  | { status: "problem"; problem: MediaProblem };

function hasVideo(info: MediaInfo): info is VideoMedia {
  return info.video !== null;
}

export function useVideoSource(file: File) {
  const [state, setState] = useState<SourceState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    inspectMedia(file, { signal: controller.signal }).then(
      (info) => {
        if (controller.signal.aborted) return;
        if (!hasVideo(info)) setState({ status: "problem", problem: "no-video" });
        else if (!(info.duration > 0)) setState({ status: "problem", problem: "unreadable" });
        else setState({ status: "ready", info });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "problem", problem: problemOf(error) });
      },
    );
    return () => controller.abort();
  }, [file]);

  return state;
}
