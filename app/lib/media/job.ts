import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { isAbortError, joinMedia, problemOf, releaseMedia } from "./client";
import type { JoinRecipe, MediaProblem } from "./types";

type JoinJob = { status: "idle" } | { status: "working"; progress: number | null } | { status: "failed"; problem: MediaProblem };
type JoinResult = { file: Blob; name: string; duration: number };

export function useMediaJob() {
  const running = useRef<AbortController | null>(null);
  const kept = useRef<Blob | null>(null);

  useEffect(
    () => () => {
      running.current?.abort();
      releaseMedia(kept.current);
    },
    [],
  );

  return {
    start() {
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      return controller.signal;
    },
    cancel() {
      running.current?.abort();
      running.current = null;
    },
    keep(blob: Blob | null) {
      if (kept.current !== blob) releaseMedia(kept.current);
      kept.current = blob;
    },
  };
}

export function useJoin() {
  const media = useMediaJob();
  const [job, setJob] = useState<JoinJob>({ status: "idle" });
  const [result, setResult] = useState<JoinResult | null>(null);

  function discard() {
    media.cancel();
    media.keep(null);
    setResult(null);
    setJob({ status: "idle" });
  }

  async function join(files: File[], recipe: JoinRecipe, name: string) {
    discard();
    const signal = media.start();
    setJob({ status: "working", progress: 0 });
    try {
      const joined = await joinMedia(files, recipe, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setJob({ status: "working", progress });
        },
      });
      if (signal.aborted) {
        releaseMedia(joined.file);
        return;
      }
      media.keep(joined.file);
      setResult({ file: joined.file, name, duration: joined.duration });
      setJob({ status: "idle" });
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) setJob({ status: "failed", problem: problemOf(error) });
    }
  }

  return { job, result, discard, join };
}

export function enabledButton(area: RefObject<HTMLElement | null>) {
  return area.current?.querySelector<HTMLElement>("button:enabled");
}

export function mainButton(area: RefObject<HTMLElement | null>) {
  return [...(area.current?.querySelectorAll<HTMLElement>("[data-main-action]:enabled") ?? [])].find((button) => button.offsetParent !== null);
}

export function useRefocus(step: unknown, target: () => HTMLElement | null | undefined) {
  const last = useRef(step);
  const focus = useEffectEvent(() => target()?.focus());

  useEffect(() => {
    if (Object.is(last.current, step)) return;
    last.current = step;
    const active = document.activeElement;
    if (!active || active === document.body) focus();
  }, [step]);
}
