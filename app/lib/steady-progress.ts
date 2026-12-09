import { useEffect, useState } from "react";

type Mark = { key: string; done: number; total: number; at: number; step: number };

const ceiling = 0.95;

export function steadyFraction(done: number, total: number, elapsed: number, step: number) {
  if (total <= 0) return 0;
  if (done >= total) return 1;
  const share = ceiling * (1 - Math.exp((-2 * Math.max(0, elapsed)) / Math.max(1, step)));
  return Math.min(1, (Math.max(0, done) + share) / total);
}

export function nextStep(previous: Mark, done: number, at: number) {
  if (done <= previous.done) return previous.step;
  return (at - previous.at) / (done - previous.done);
}

export function useSteadyProgress(done: number, total: number, { key = "", guess = 1000 }: { key?: string; guess?: number } = {}) {
  const [mark, setMark] = useState<Mark | null>(null);
  const [now, setNow] = useState(0);
  const active = total > 0 && done < total;

  useEffect(() => {
    const at = performance.now();
    setMark((previous) => {
      const same = previous !== null && previous.key === key && previous.total === total;
      return { key, done, total, at, step: same ? nextStep(previous, done, at) : guess };
    });
    setNow(at);
  }, [key, done, total, guess]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, [active, key]);

  if (total <= 0) return 0;
  if (!mark || mark.key !== key || mark.done !== done || mark.total !== total) return Math.min(1, done / total);
  return steadyFraction(done, total, now - mark.at, mark.step);
}
