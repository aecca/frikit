import { useEffect, useRef } from "react";
import { levelOf } from "./logic";

const bar = 3;
const gap = 2;
const step = 50;

export function LevelMeter({ stream, paused }: { stream: MediaStream; paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frozen = useRef(paused);

  useEffect(() => {
    frozen.current = paused;
  }, [paused]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const levels: number[] = [];
    let frame = 0;
    let last = 0;
    let peak = 0;

    function draw() {
      if (!element || !context) return;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(element.clientWidth * ratio);
      const height = Math.round(element.clientHeight * ratio);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      context.clearRect(0, 0, width, height);
      context.fillStyle = getComputedStyle(element).color;
      const pitch = (bar + gap) * ratio;
      levels.forEach((level, index) => {
        const x = width - (levels.length - index) * pitch;
        if (x + bar * ratio < 0) return;
        const size = Math.max(2 * ratio, level * height);
        context.fillRect(x, (height - size) / 2, bar * ratio, size);
      });
    }

    function tick(now: number) {
      analyser.getFloatTimeDomainData(samples);
      peak = Math.max(peak, levelOf(samples));
      if (now - last >= step) {
        last = now;
        if (!frozen.current) {
          levels.push(peak);
          if (levels.length > 400) levels.shift();
          draw();
        }
        peak = 0;
      }
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      void audio.close();
    };
  }, [stream]);

  return <canvas ref={canvas} aria-hidden className="h-16 w-full text-muted-foreground" />;
}
