import { type RefObject, useEffect, useRef, useState } from "react";
import type { Span } from "~/lib/media/timeline";
import { fadeGain } from "~/lib/media/types";

type Take = { span: Span; fadeIn: number; fadeOut: number };

export function usePlayer(file: File, take: Take, duration: number, playhead: RefObject<HTMLSpanElement | null>) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const frame = useRef(0);
  const latest = useRef(take);
  const [playing, setPlaying] = useState(false);
  const [playable, setPlayable] = useState(true);

  useEffect(() => {
    latest.current = take;
  });

  function show(time: number | null) {
    const element = playhead.current;
    if (!element) return;
    element.style.opacity = time === null ? "" : "1";
    if (time !== null) element.style.left = `${(time / duration) * 100}%`;
  }

  function stop() {
    cancelAnimationFrame(frame.current);
    audio.current?.pause();
    setPlaying(false);
    show(null);
  }

  function tick() {
    const element = audio.current;
    if (!element) return;
    const { span, fadeIn, fadeOut } = latest.current;
    const time = element.currentTime;
    if (element.paused || element.ended || time >= span[1]) {
      stop();
      return;
    }
    element.volume = Math.min(1, Math.max(0, fadeGain(time - span[0], span[1] - span[0], fadeIn, fadeOut)));
    show(time);
    frame.current = requestAnimationFrame(tick);
  }

  async function play() {
    const element = audio.current;
    if (!element) return;
    const { span, fadeIn, fadeOut } = latest.current;
    cancelAnimationFrame(frame.current);
    element.currentTime = span[0];
    element.volume = fadeGain(0, span[1] - span[0], fadeIn, fadeOut);
    setPlaying(true);
    show(span[0]);
    try {
      await element.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotSupportedError") setPlayable(false);
      stop();
      return;
    }
    frame.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const element = new Audio();
    const fail = () => setPlayable(false);
    element.preload = "auto";
    element.addEventListener("error", fail);
    element.src = url;
    audio.current = element;
    return () => {
      cancelAnimationFrame(frame.current);
      element.removeEventListener("error", fail);
      element.pause();
      element.removeAttribute("src");
      element.load();
      audio.current = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return {
    playing,
    playable,
    stop,
    toggle() {
      if (playing) stop();
      else void play();
    },
  };
}
